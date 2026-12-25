package domain

import "time"

// vietnam is Asia/Ho_Chi_Minh. The offset has not changed since 1975, and a
// fixed one needs no time zone database on the server.
var vietnam = time.FixedZone("Asia/Ho_Chi_Minh", 7*60*60)

// StartOfDay is the moment the Vietnam day of t began.
func StartOfDay(t time.Time) time.Time {
	y, m, d := t.In(vietnam).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, vietnam).UTC()
}

// DateOf is the calendar date of t in Vietnam, as midnight UTC: a date, not a
// moment.
func DateOf(t time.Time) time.Time {
	y, m, d := t.In(vietnam).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// NextDay is the next midnight in Vietnam.
func NextDay(t time.Time) time.Time {
	y, m, d := t.In(vietnam).Date()
	return time.Date(y, m, d+1, 0, 0, 0, 0, vietnam).UTC()
}

// NextMonth is the moment the next month begins in Vietnam.
func NextMonth(t time.Time) time.Time {
	y, m, _ := t.In(vietnam).Date()
	return time.Date(y, m+1, 1, 0, 0, 0, 0, vietnam).UTC()
}

// MonthOf is the calendar month t falls in, in Vietnam: the date of its first
// day, as in DateOf.
func MonthOf(t time.Time) time.Time {
	y, m, _ := t.In(vietnam).Date()
	return time.Date(y, m, 1, 0, 0, 0, 0, time.UTC)
}

// InVietnam shows a moment on Vietnamese clocks.
func InVietnam(t time.Time) time.Time { return t.In(vietnam) }

// ParseInVietnam reads a time that was written down in Vietnam without a zone.
func ParseInVietnam(layout, value string) (time.Time, error) {
	t, err := time.ParseInLocation(layout, value, vietnam)
	return t.UTC(), err
}
