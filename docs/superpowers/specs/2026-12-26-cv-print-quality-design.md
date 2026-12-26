# CV print quality and a smaller set of templates

Approved by the owner on 2026-12-26.

## Why

A CV that EzCV prints goes to an employer. An audit of all 46 templates found the same faults in
each of them, because they share their drawing code:

- A project's name and address, a certificate's title and date, and an award's title and date stood
  about 1pt apart in height.
- Nothing in a PDF, a Word file or a shared page could be pressed.
- Only the last page had its number, and a CV of one page said "Page 1 of 1".
- Justified text left holes between words and ran up to 8pt past the right margin.
- A heading was almost as far from its own text as from the section above it.
- `2021-09-01` was printed as it is stored, and a skill without a level was called "Advanced".

Some templates also look unlike anything an employer expects.

## Approaches

- **A, chosen: repair the shared drawing code.** Every template gains at once, and one test measures
  all of them. CVs that exist change a little.
- B: repair only the one-column templates. Less to check, but the others stay wrong.
- C: draw new templates beside the old ones. The faults would stay in every CV that exists.

## What changes

1. **Rows.** Texts that share a row share a baseline. The first headings of two columns start level.
2. **Links.** E-mail, phone, website, profiles, project, certificate and award addresses can be
   pressed in the PDF, the Word file and on the shared page. LinkedIn and GitHub names without an
   address get the usual one. Only `http(s)`, `mailto` and `tel` are ever made into a link.
3. **Addresses** are printed without `https://`. One that does not fit beside the name of its project
   goes on a line of its own.
4. **Spacing** comes from one scale (`spacing.ts`): sections are clearly further apart than entries,
   and a heading is close to its text. A CV with only a few lines on its last page is drawn with the
   closer scale if that saves the page (`fit-pages.ts`), so that no CV gets a page more than before.
5. **Text is aligned left.** Justifying needs hyphenation, which the engine does not have.
6. **Dates** stored as `2021-09` or `2021-09-01` are printed as `09/2021` (`2021/09` in Chinese,
   Japanese and Korean). Anything else is printed as typed.
7. **Skill levels** are drawn only when one was chosen, and are named in the language of the CV.
8. **Page numbers** are on every page, and on none when there is only one.
9. **18 templates leave the lists**: the gallery, the picker, the AI and MCP. They can still be drawn,
   so a CV that uses one keeps its template until its owner picks another.

## The templates that leave

`terminal-noir`, `monolith-dark`, `brutalist-mono`, `pikachu`, `leafish`, `gengar`, `chikorita`,
`ditgar`, `porygon`, `ribbon-creative`, `nordic-pastel`, `swiss-grid`, `photo-band`, `photo-twotone`,
`photo-sunrise`, `photo-blush`, `photo-graduate`, `photo-teal`.

## Privacy

A link carries its address, so an address that can be pressed also belongs in the data attached to
the PDF and in the shared view. An address that is not made into a link stays out, as does that of a
volunteer entry, which is not linked.

## Not included

New templates, new design settings, and the cover letter's own layout.
