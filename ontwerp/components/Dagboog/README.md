De zonnebaan uit het logo als klein, levend element: de zon staat waar de dag is.

**Gebruik** naast de tijd op het dagscherm, 168 × 112px. Het is een aanvulling: het woord van het dagdeel doet het werk. 's Nachts verbergt de component zichzelf (`[data-theme="nacht"]`).

**De bouwer levert** de positie van de zon: 07:00 = links (180°), 22:00 = rechts (0°), lineair daartussen. Punt op de boog: `x = 60 + 46·cos(θ)`, `y = 66 − 46·sin(θ)` in een viewBox van 120 × 80. Stippen binnen 24° van de zon vallen weg.

**Niet doen:** animeren (de zon verspringt stil met de tijd mee), een getal of label in de boog, de boog gebruiken zonder het woord van het dagdeel.
