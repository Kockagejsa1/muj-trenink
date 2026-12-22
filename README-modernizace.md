# Můj trénink 2.0 – návrh modernizace

Moderní mobilní vzhled pro stávající aplikaci. Zachovává `app.js`, lokální úložiště `mujTreninkPWA_v1`, tréninkovou historii, úpravy plánů, časovač a zálohu.

## Změny
- Moderní tmavý a světlý design, zaoblené karty, čitelnější písmo.
- Větší pole pro editaci vah a opakování, potvrzení série klávesou Enter.
- Přehlednější editor, kalendář i statistiky.
- Lepší použitelnost na mobilu a označení polí pro čtečky.

## Důležité
Data jsou v localStorage konkrétní domény a prohlížeče, nikoliv na GitHubu. Před nasazením v původní aplikaci použijte **ZÁLOHA → EXPORT**. Po sloučení změn zůstává klíč úložiště beze změny. GitHub Pages lze nasadit bez buildu (Settings → Pages → main / root).
