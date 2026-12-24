package domain

import "slices"

type PackID string

const (
	PackSmall  PackID = "small"
	PackMedium PackID = "medium"
	PackLarge  PackID = "large"
)

// Pack is a number of credits for a price. The credits never expire.
type Pack struct {
	ID       PackID
	PriceVND int64
	Credits  int
}

var packs = []Pack{
	{ID: PackSmall, PriceVND: 25_000, Credits: 30},
	{ID: PackMedium, PriceVND: 59_000, Credits: 80},
	{ID: PackLarge, PriceVND: 99_000, Credits: 150},
}

// Packs are the packs on sale, smallest first. Prices live only here.
func Packs() []Pack { return slices.Clone(packs) }

func PackByID(id string) (Pack, bool) {
	i := slices.IndexFunc(packs, func(p Pack) bool { return string(p.ID) == id })
	if i < 0 {
		return Pack{}, false
	}
	return packs[i], true
}
