# MŮJ TRÉNINK – PWA v83

Tato verze zachovává existující úložiště `mujTreninkPWA_v1` a nepřepisuje ani nemaže uloženou historii, váhy, opakování nebo základní plány.

## Změny ve v83
- V rozbalovacím seznamu cviků se u dokončeného cviku zobrazuje zelená ✓.
- Pauza používá přesný čas konce; po návratu z uzamčeného displeje se čas dopočítá podle skutečného času.
- Posledních 5 sekund pauzy má zvukové odpočítávání a konec pauzy výraznější zvuk.
- Plán lze upravit pouze pro konkrétní datum. Základní plán dne v týdnu zůstává nedotčen.
- U data s vlastní úpravou lze zvolit „POUŽÍT ZÁKLADNÍ PLÁN PRO TENTO DEN“.

Poznámka: běžná PWA/Chrome nemůže zaručit přehrání zvuku po celou dobu, kdy je telefon zcela uzamčen a Chrome je systémem uspán. Po probuzení se ale čas dopočítá podle skutečného času.


## Aktualizace v97
- Hromadná změna týdenního plánu platí od vybraného dne, nejdříve od dnešního data, a zachovává všechny předchozí dny i jejich evidované série. Vlastní úpravy jiných jednotlivých termínů zůstávají zachovány.
- U dnešního rozpracovaného tréninku lze bezpečně přidat série (např. ze tří na čtyři), pokud původní uložené série zůstanou zachované. Neplatné změny, které by přepsaly záznamy, jsou odmítnuty.
- Automatický test: `node tests/plan-regression.cjs`.
