package httpdelivery

import "github.com/go-chi/chi/v5"

// Routes mounts the credit endpoints. The caller must wrap it in an
// authentication middleware.
func (h *Handler) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/credits", h.Credits)
	r.Get("/history", h.History)
	return r
}
