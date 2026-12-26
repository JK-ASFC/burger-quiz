package main

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func dial(t *testing.T, url string) *websocket.Conn {
	t.Helper()
	c, _, err := websocket.Dial(context.Background(), url, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.CloseNow() })
	return c
}

func say(t *testing.T, c *websocket.Conn, text string) {
	t.Helper()
	if err := c.Write(context.Background(), websocket.MessageText, []byte(text)); err != nil {
		t.Fatal(err)
	}
}

func TestRelay(t *testing.T) {
	s := httptest.NewServer(handler(8420))
	defer s.Close()
	url := "ws" + strings.TrimPrefix(s.URL, "http") + "/ligne"
	screen, phone, other := dial(t, url), dial(t, url), dial(t, url)
	say(t, screen, `{"j":"a"}`)
	say(t, phone, `{"j":"a"}`)
	say(t, other, `{"j":"b"}`)
	time.Sleep(100 * time.Millisecond)
	say(t, phone, `{"n":"a","e":"buzz","p":{"x":1}}`)

	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if _, raw, err := screen.Read(ctx); err != nil || string(raw) != `{"n":"a","e":"buzz","p":{"x":1}}` {
		t.Fatalf("l'écran a reçu %q, %v", raw, err)
	}
	for name, c := range map[string]*websocket.Conn{"l'émetteur": phone, "une autre ligne": other} {
		ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
		if _, raw, err := c.Read(ctx); err == nil {
			t.Errorf("%s a reçu %q", name, raw)
		}
		cancel()
	}
}

func TestRefusals(t *testing.T) {
	s := httptest.NewServer(handler(8420))
	defer s.Close()
	url := "ws" + strings.TrimPrefix(s.URL, "http") + "/ligne"
	if _, _, err := websocket.Dial(context.Background(), url, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {"https://ailleurs.example"}}}); err == nil {
		t.Error("une page venue d'ailleurs peut se connecter")
	}
	req, _ := http.NewRequest("GET", s.URL+"/", nil)
	req.Host = "ailleurs.example"
	if res, err := http.DefaultClient.Do(req); err != nil || res.StatusCode != http.StatusForbidden {
		t.Errorf("nom de site étranger accepté : %v %v", res, err)
	}
	res, err := http.Get(s.URL + "/config.js")
	if err != nil {
		t.Fatal(err)
	}
	if body, _ := io.ReadAll(res.Body); !strings.Contains(string(body), `"local":true`) || strings.Contains(string(body), "supabase") {
		t.Errorf("config.js : %s", body)
	}
}
