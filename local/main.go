// Burger Quiz sans internet : ce programme contient tout le site, l'ouvre sur l'ordinateur,
// et relie l'écran de jeu aux téléphones branchés sur le même Wi-Fi. Rien ne sort du réseau local.
package main

import (
	"context"
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os/exec"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
)

// Copie du site, préparée par construire.sh
//
//go:embed all:site
var site embed.FS

const (
	maxMessage = 1 << 20 // une photo ou un morceau de partie
	maxTopics  = 200
	queueSize  = 256
)

// Un message : j rejoint une ligne, l la quitte, n y envoie l'événement e avec les données p.
type message struct {
	Join  string          `json:"j,omitempty"`
	Leave string          `json:"l,omitempty"`
	Name  string          `json:"n,omitempty"`
	Event string          `json:"e,omitempty"`
	Data  json.RawMessage `json:"p,omitempty"`
}

type client struct {
	out    chan []byte
	topics map[string]bool
	cancel context.CancelFunc
}

type hub struct {
	mu     sync.Mutex
	topics map[string]map[*client]bool
}

func (h *hub) join(c *client, name string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(name) > 100 || len(c.topics) >= maxTopics {
		return
	}
	if h.topics[name] == nil {
		h.topics[name] = map[*client]bool{}
	}
	h.topics[name][c] = true
	c.topics[name] = true
}

func (h *hub) leave(c *client, name string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.drop(c, name)
}

func (h *hub) drop(c *client, name string) {
	delete(c.topics, name)
	delete(h.topics[name], c)
	if len(h.topics[name]) == 0 {
		delete(h.topics, name)
	}
}

func (h *hub) gone(c *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for name := range c.topics {
		h.drop(c, name)
	}
}

// Tous ceux qui sont sur la ligne reçoivent le message, sauf celui qui l'envoie.
func (h *hub) send(from *client, name string, raw []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.topics[name] {
		if c == from {
			continue
		}
		select {
		case c.out <- raw:
		default: // un téléphone trop lent ne bloque pas les autres : il se reconnectera
			c.cancel()
		}
	}
}

func (h *hub) serve(w http.ResponseWriter, r *http.Request) {
	// Par défaut, seules les pages servies par ce programme peuvent se connecter
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	defer conn.CloseNow()
	conn.SetReadLimit(maxMessage)
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	c := &client{out: make(chan []byte, queueSize), topics: map[string]bool{}, cancel: cancel}
	defer h.gone(c)

	go func() {
		defer cancel()
		beat := time.NewTicker(20 * time.Second)
		defer beat.Stop()
		for {
			step, done := context.WithTimeout(ctx, 10*time.Second)
			var err error
			select {
			case <-ctx.Done():
				err = ctx.Err()
			case raw := <-c.out:
				err = conn.Write(step, websocket.MessageText, raw)
			case <-beat.C: // un téléphone parti sans prévenir est oublié
				err = conn.Ping(step)
			}
			done()
			if err != nil {
				return
			}
		}
	}()

	for {
		_, raw, err := conn.Read(ctx)
		if err != nil {
			return
		}
		var m message
		if json.Unmarshal(raw, &m) != nil {
			continue
		}
		switch {
		case m.Join != "":
			h.join(c, m.Join)
		case m.Leave != "":
			h.leave(c, m.Leave)
		case m.Name != "":
			h.send(c, m.Name, raw)
		}
	}
}

// Adresses de cet ordinateur sur le réseau local, la plus probable en premier.
func addresses() []string {
	type found struct {
		ip    string
		score int
	}
	var list []found
	ifaces, _ := net.Interfaces()
	for _, i := range ifaces {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		name := strings.ToLower(i.Name)
		score := 0
		for _, v := range []string{"virtual", "vethernet", "vmware", "docker", "wsl", "tun", "tap", "vpn", "bridge", "br-", "tailscale", "bluetooth"} {
			if strings.Contains(name, v) {
				score -= 10
			}
		}
		if strings.Contains(name, "wi-fi") || strings.HasPrefix(name, "wl") || strings.Contains(name, "wifi") {
			score += 5
		}
		addrs, _ := i.Addrs()
		for _, a := range addrs {
			n, ok := a.(*net.IPNet)
			if !ok || n.IP.To4() == nil {
				continue
			}
			s := score
			if n.IP.To4()[0] == 192 {
				s += 2
			}
			if !n.IP.IsPrivate() { // adresse inhabituelle : proposée en dernier
				s -= 20
			}
			list = append(list, found{n.IP.String(), s})
		}
	}
	sort.SliceStable(list, func(a, b int) bool { return list[a].score > list[b].score })
	out := []string{}
	for _, f := range list {
		out = append(out, f.ip)
	}
	return out
}

// On ne répond qu'à une adresse chiffrée ou à localhost : un site internet ne peut pas se faire passer pour le jeu.
func localOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host
		}
		if host != "localhost" && net.ParseIP(host) == nil {
			http.Error(w, "Adresse refusée", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func handler(port int) http.Handler {
	files, err := fs.Sub(site, "site")
	if err != nil {
		log.Fatal(err)
	}
	h := &hub{topics: map[string]map[*client]bool{}}
	mux := http.NewServeMux()
	mux.HandleFunc("/ligne", h.serve)
	mux.HandleFunc("/config.js", func(w http.ResponseWriter, _ *http.Request) {
		bases := []string{}
		for _, ip := range addresses() {
			bases = append(bases, fmt.Sprintf("http://%s:%d/", ip, port))
		}
		conf, _ := json.Marshal(map[string]any{"local": true, "bases": bases})
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		fmt.Fprintf(w, "window.BQ_CONFIG = %s;\n", conf)
	})
	static := http.FileServerFS(files)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		static.ServeHTTP(w, r)
	})
	return localOnly(mux)
}

func openBrowser(url string) {
	switch runtime.GOOS {
	case "windows":
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		_ = exec.Command("open", url).Start()
	default:
		_ = exec.Command("xdg-open", url).Start()
	}
}

func main() {
	port := flag.Int("port", 8420, "port du site")
	quiet := flag.Bool("sans-navigateur", false, "ne pas ouvrir le navigateur")
	flag.Parse()

	home := fmt.Sprintf("http://localhost:%d/", *port)
	ln, err := net.Listen("tcp4", fmt.Sprintf(":%d", *port))
	if err != nil {
		// Le port reste le même d'une fois à l'autre : les parties enregistrées dans le navigateur y sont liées
		fmt.Printf("\n  Burger Quiz est peut-être déjà ouvert : %s\n  Sinon, fermez l'autre fenêtre Burger Quiz et recommencez.\n\n  (%v)\n", home, err)
		if !*quiet {
			openBrowser(home)
		}
		time.Sleep(15 * time.Second)
		return
	}
	fmt.Printf("\n  BURGER QUIZ, sans internet\n\n  Sur cet ordinateur : %s\n", home)
	if ips := addresses(); len(ips) == 0 {
		fmt.Println("  Aucun réseau trouvé : branchez l'ordinateur au Wi-Fi des téléphones, puis rechargez la page.")
	} else {
		for _, ip := range ips {
			fmt.Printf("  Pour les téléphones : http://%s:%d/buzzer.html\n", ip, *port)
		}
	}
	fmt.Print("\n  Si Windows demande une autorisation, acceptez pour les réseaux privés.\n  Laissez cette fenêtre ouverte pendant toute la partie.\n\n")
	if !*quiet {
		go openBrowser(home)
	}
	srv := &http.Server{Handler: handler(*port), ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(srv.Serve(ln))
}
