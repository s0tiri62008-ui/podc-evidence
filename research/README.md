# Feasibility spike

`feasibility-spike.py` is a throwaway prototype, not the product. It reads Google Docs HTML exports of four real briefs (not committed), splits them into evidence cards and applies a first pass of rule checks.

Run on 27 Nov 2026 against Catfish Neg, Cali Forestry Neg, Maintain SQ Subsidies General Neg and Eliminate Crop Insurance Subsidies Neg:

- 77 cards detected across the four briefs.
- Of the 10 coach comments still open in Catfish Neg and Cali Forestry Neg, 9 fall on a card the spike flagged for the same reason. It missed the "date" half of two "author and date?" comments.
- The tenth was missed because a citation and its quote shared one paragraph, which merged two cards.
- It also flagged problems no coach comment mentions: three quotes containing ellipses and several quotes without quotation marks in Cali Forestry Neg.
- Two false alarms came from treating any four-digit number as a year ("H.R. 2091", a DOI containing "1029").
- 61 of the 77 cards fail at least one rule under the stricter single citation layout. Most existing cards predate that layout.

Conclusions carried into the design: rules are enough without AI; dates must be read from their position in the citation, not by scanning for numbers; a citation and quote in one paragraph must be handled; existing briefs need a report-only mode.
