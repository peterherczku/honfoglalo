# Megyeharc

Térképes kvízstratégia a történelmi Magyar Királyság 71 vármegyéjén (1910). 3–5 játékos, egy készüléken felváltva.

## Futtatás helyben

Statikus oldal, nincs build lépés. Bármilyen webszerverrel:

```bash
npx serve .
# vagy
python -m http.server 8000
```

## Vercel

1. Töltsd fel a mappát egy GitHub-tárolóba, és a Vercelen importáld (Framework: **Other**, nincs build parancs, Output: a gyökérmappa).
2. Vagy a mappából: `npx vercel` majd `npx vercel --prod`.

## Fájlok

- `index.html` – a játék (felület, szabályok, motor)
- `js/questions.js` – a kérdésbank (`MCQ` feleletválasztós, `TIPQ` becslős)
- `js/map.js` – a térkép (vármegyék SVG-útvonalai, szomszédság, folyók, díszítés)
- `tools/geo2.py` – a térképet előállító szkript (Python + shapely)

## Online mód

A claude.ai-os változat a Claude szobafunkcióját használja az online játékhoz. Ez Vercelen nem érhető el, ott a gomb le van tiltva. Online játékhoz valós idejű háttérszolgáltatás kell (például Supabase Realtime, Ably vagy PartyKit), a hálózati rész (`initRoom`, `enter`, `G.emit`/`G.on`) erre cserélhető.

## Források és licenc

- Vármegyehatárok 1910: OpenHistoricalMap (CC0), a https://github.com/subucni/HungarianKingdom feldolgozásában.
- Folyók, tavak, partvonal: Natural Earth (közkincs).
