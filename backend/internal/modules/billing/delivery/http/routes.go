package httpdelivery

import "github.com/go-chi/chi/v5"

// Routes mounts the credit and order endpoints. The caller must wrap it in an
// authentication middleware. Packs and the webhook are not part of it: they
// need no session.
func (h *Handler) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/credits", h.Credits)
	r.Get("/history", h.History)
	r.Post("/orders", h.CreateOrder)
	r.Get("/orders/{id}", h.Order)
	return r
}
