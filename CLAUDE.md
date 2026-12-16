# Finanse domowe — notatki dla Claude

## Zasady, których nie wolno złamać

- **Repozytorium i strona są publiczne.** Nigdy nie commituj jawnych danych finansowych: eksportów JSON, paczek przed zaszyfrowaniem, kwot w komunikatach commitów, README ani testach. Pliki robocze z danymi trzymaj poza repozytorium.
- **Push do `main` to wdrożenie.** GitHub Pages publikuje `main` po ok. 1–2 minutach, a użytkowniczka trzyma w tej aplikacji prawdziwe dane (localStorage, klucz `finanse-domowe-v1`).
- **`migrate()` musi przyjąć każdy starszy zapis i nie może rzucić wyjątkiem.** Przy błędzie `load()` startuje z pustymi danymi, a autozapis je utrwala. Każde nowe pole dodaj do `defaults()` i do `migrate()`.
- Przed pushem uruchom `node tools/smoke.mjs` (Playwright + Chrome; `CHROME=/usr/bin/google-chrome`, jeśli trzeba wskazać przeglądarkę).

## Budowa

Cała aplikacja to `index.html` (CSS i JS w środku), bez builda i bez zależności.

- Stan: obiekt `S` — `settings`, `debts`, `categories`, `items` (pozycje budżetu: `fix` / `var` / `res`), `expenses`, `months[RRRR-MM]` (`extras`, `fixed`, `paid`, `inc`, `due`), `debtEvents`, `goalEvents`, `reservePays`, `goals`, `card`, `cardPays`, `sync`, `rules`, `learn`, `dismissed`, `ledger`, `banks`, `plans`, `notes`, `checked`, `quarantine`, `accounts`, `incomeCats`, `needs`, `recNames`.
- Widoki to funkcje zwracające HTML (`vStart`, `vBudzet`, …); akcje w `ACT` / `CHG` przez `data-act` / `data-change`; formularze przez `sheet()`.
- Teksty po polsku, krótkie, w 2. osobie. Kwoty zawsze przez `zl()` / `fmt()`.

## Transakcje, import i wnioski

Zakładka „Transakcje” (`vTransakcje`: Podsumowanie / Lista / Wnioski); Ustawienia są pod ikoną w nagłówku, nie w dolnej nawigacji.

- Wydatek ma dodatkowo: `b` — koszyk (`n` potrzeby, `w` zachcianki, `s` oszczędności, `o` inne — poza planem podziału dochodu, kategoria zostaje), `src:'rev'` i `k` (klucz duplikatu) dla importu, `rev` (czy przejrzany), `mood`, `fx` (id stałej pozycji budżetu, którą opłaca). Wpis z `cat:''` to oszczędności/inwestycja — poza budżetem. Wpis z `fx` nie liczy się do wydatków zmiennych: import wpisuje sumę do `months[RRRR-MM].fixed`.
- Import (`importRevolut`): CSV z Revoluta wgrywany tym samym przyciskiem co plik danych. Kolejność klasyfikacji (`classify`): `S.learn` (wyuczone z przeglądu, klucz `mkey(opis)`) → `S.rules` (pierwsza pasująca; `skip` przelew własny, `sav` oszczędności, `debt` rata, `cat`+`b`+`fx`) → kategoria domyślna. Duplikaty: `txKey` = kwota + saldo po operacji + początek opisu.
- Przegląd tygodnia (`RV`, `renderRev`, `revAssign`): kolejka to wpisy z `src` bez `rev`; każdy wybór zapisuje się do `S.learn`.
- Wnioski (`insights()`): wyłącznie jawne reguły progowe, każda z opisem w polu `rule`. Ukryte id trafiają do `S.dismissed`.
- Plan podziału: `settings.split` (procenty n/w/s), liczony od faktycznego dochodu miesiąca w `monthStats()`.
- Dług z `auto:true` i dniem płatności odhacza ratę sam po terminie (`autoPay()`, po pierwszej synchronizacji; id `auto-<dług>-<RRRR-MM>`).
- Reguły z nazwiskami i nazwami kont użytkowniczki to dane prywatne: wysyłaj je paczką (`set` na `rules`), nigdy w `defaults()`.

## Historia operacji

Zakładka „Historia” (`vHistoria`, `ledRows`, `ledForm`) pokazuje `S.ledger` — każdą operację z banku, także przelewy własne, przeniesienia, raty i wpływy.

- Wiersz: `id`, `date`, `bank` (nazwa konta, lista w `S.banks`), `amount` ze znakiem (minus = obciążenie), `title`, `note`, `type` (klucze `LT`), `cat`, `other` (druga strona), `inB` (liczy się w budżecie), `q` (do wyjaśnienia), `k` (klucz duplikatu), `fx`, `exp`.
- **Źródłem prawdy jest wiersz historii.** `ledSyncAll()` (wołane z `migrate()` i po każdej edycji) tworzy, aktualizuje lub usuwa powiązany wpis w `S.expenses` (`id` = `x` + id wiersza, pole `lid`) dla wierszy z `inB` i rodzajem z `LBUD` (zakup, przelew, gotówka, opłata, zwrot) albo `inwest`. Zmiana wydatka z innego miejsca wraca do wiersza przez `expToLed()`.
- Import CSV dodaje do historii wszystkie operacje wyciągu (pyta o konto), a wydatki od razu księguje i wysyła do przeglądu.
- Paczką dodawaj wiersze przez `upsert` na `ledger` ze stałymi `id`. Powiązanych wydatków nie wysyłaj — powstaną same. Dla okresów, w których użytkowniczka mogła już wpisać wydatki ręcznie, ustaw `inB:false` (sama je zaksięguje przyciskiem w Historii).

## Plany wydatków, formularz operacji, tryb edycji

- Plan wydatku: `S.plans` (`id`, `name`, `budget`, `from`, `to`, `note`, `active`); wiersz historii i ręczny wydatek mają pole `plan`. Suma: `planSum()` (wiersze historii + wydatki bez `lid`). Plan `active` dostaje nowe szybkie wydatki ze Startu. Widok: Historia → „Plany wydatków” (`vPlany`).
- Operację dodaje i edytuje `composer()` — zdanie „Wydatek/Przelew/Wpływ [kwota] z [konto] na/u [druga strona] po co [notatka]”. Rodzaje spoza tego wzoru (dług, inwestycja) otwierają pełny `ledForm()`.
- Tryb edycji (`settings.edit`): `ed(ścieżka, etykieta, html)` robi z kwoty przycisk; `S.checked[ścieżka]` to data sprawdzenia, `S.notes[ścieżka]` to uwaga użytkowniczki („co się zmieni i kiedy”). Ścieżki mają składnię `syncPath`, więc uwagi z „Kopiuj uwagi dla Claude” przekładają się wprost na operacje `set` w paczce.
- `migrate()` usuwa niepełne elementy `ledger`, `debts`, `items`, `plans` (bez nazwy/daty/kwoty). Dzięki temu `set` na `lista[id]` z częściową wartością jest bezpieczny, gdy elementu już nie ma. Paczkę wymagającą nowych pól zaczynaj od operacji na nowej liście (np. `upsert` na `plans`) — starsza wersja aplikacji odrzuci ją wtedy w całości i ponowi po aktualizacji.

## Okres rozliczeniowy

`settings.periodDay` (1–28) to dzień, w którym zaczyna się okres budżetowy. Klucz `RRRR-MM` w całej aplikacji (`months`, `ym` w zdarzeniach, `U.ym`, `ymNow()`) oznacza okres nazwany od miesiąca, w którym się zaczyna — przy `periodDay=10` „2026-11” to 10.11–9.12. Datę do okresu przypisuje `perOf(data)`; granice dają `perStart`/`perEnd`, datę płatności z dnia miesiąca `perDate(okres, dzień)`. Nie używaj `data.slice(0,7)` do budżetu. Kalendarzowo liczą się tylko nagłówki miesięcy w Historii i cykle karty kredytowej.

## Weryfikacja i comiesięczna kontrola

- Wszystko, co niepewne, ma jedno oznaczenie „do weryfikacji” (bursztynowe): wiersz historii z `q:true`, dług/pozycja z `confirm`, wpisy w `S.quarantine`. Zbiera je `verifyCard()` na Starcie. Gdy wysyłasz paczką coś, czego nie jesteś pewna, ustaw `q:true` i napisz w `note`, co trzeba sprawdzić.
- Pojedynczy wydatek o kwocie od `BIG` (20 000 zł) `migrate()` zdejmuje z budżetu do `S.quarantine` (wiersz historii dostaje `inB:false`, `q:true`); użytkowniczka przywraca go (`okBig`) albo usuwa. `migrate()` zamienia też kwoty tekstowe na liczby.
- Rytm ustalony 1.12.2026: raz w miesiącu użytkowniczka wysyła wyciągi (Revolut jako plik, PKO i Millennium jako zrzuty) „do kontroli”. Uzgodnij je z historią: nowe operacje wyślij paczką jako wiersze `ledger`, przelewy między własnymi kontami sparuj, rozbieżności oznacz `q:true`. Wyciągi to jawne dane — nie trafiają do repozytorium.

## Konta, opłaty stałe, ubezpieczenia, potrzeby

- `S.accounts` (`id` = `a-` + `slug(nazwa)`, `name`, `kind`, `debt`, `rules[{id,name,value}]`): „Moje konta” w Ustawieniach. `ledger.bank` to nazwa konta. Przelew w `composer()` na konto z `debt` zapisuje spłatę (`ledSetDebt` → zdarzenie długu, `l.dev`), na konto `inwestycja` — oszczędności.
- Opłata stała: wiersz historii z `fx` = id pozycji budżetu. `ledSyncAll()` sumuje takie wiersze w okresie i wpisuje do `months[okres].fixed` (klucze śledzi `fxAuto`); `fixStat()` daje średnią, `estimateNext()` i `periodFoot()` prognozę następnego okresu.
- Odsetki karne: kategoria `karne`, wiersze na czerwono (`isPen`), suma pod kontem w `accStat()` — zapłacone z wyciągów i szacowane przy racie po terminie.
- Ubezpieczenia: `l.ins={done,back}` — do rozliczenia wydatek jest zawieszony, potem liczy się kwota minus `back`. Widok: Transakcje → Ubezpieczenia.
- Regularny wydatek: `l.rec={days}`; dochód ma `l.incCat` (lista `S.incomeCats`).
- Potrzeby: `S.needs[{id,group,name,unit,lead,buys[{id,date,qty,price,end}]}]`, `needStat()`; podpowiedzi zbiera `notifs()` (widok „Powiadomienia” pod dzwonkiem).
- Formularz operacji kończy się przyciskiem „Zweryfikowałam” (zdejmuje `q`, ustawia `ver`); usuwanie i szczegóły są w „Więcej ustawień” (`ledForm`).

## Budżet: założone / wydano / szacowane, poza obiegiem

- `budget(ym)` liczy dla kategorii i całości trzy liczby: `limit` (założone), `done` (wydano — tylko to, co faktycznie oznaczone: wydatki z kategorią + opłaty stałe podpięte w Historii przez `fx` albo odhaczone w Płatnościach) i `est` (szacunek na koniec okresu: `done` + niezapłacone opłaty stałe wg średniej z `fixStat` + rezerwy + tempo wydatków zmiennych). Widoki („Budżet”, rozbicie w „Jak to policzone”, Wnioski) pokazują `done` i `(est)`. Pola `spent`/`fixed`/`manual` zostają dla licznika na Starcie i trendu — nie usuwaj ich.
- Cena opłaty stałej: `ACT.fixInfo` (stuknięcie pozycji w Budżecie lub „cena i historia” w formularzu operacji) ustawia „od dnia X kosztuje Y” → `items[].nextAmount` + `nextFrom` (okres, w którym wypada dzień). `itemAmt(it,ym)` zwraca właściwą kwotę dla okresu.
- „Poza obiegiem”: `S.off` (`{id,kind:'in'|'out',amount,date,form,note,cat}`) i `S.offForms` (gotówka, voucher + własne). Wydatek z kategorią dostaje powiązany wpis w `S.expenses` (`id='o'+id`, `off:true`) przez `offSyncAll(s)` — nie edytuj tych wpisów ręcznie. Dochód poza obiegiem nie wchodzi do wpływów ani budżetu. Operacja w Historii z `paid` („Zapłacono z”: gotówka/voucher) pomniejsza saldo tej formy w widgecie.
- „Tip na następny miesiąc” (`tipCard`, góra Wniosków) to reguły na liczbach użytkownika, bez tekstów na sztywno.

## Inwestycje i jedno źródło prawdy

- Zakładka „Inwestycje” (`vInwestycje`): `S.inv = {from, pos[], snaps[], moves[], seed}`. `pos` to pozycje portfela, `snaps` wyceny „na dany dzień” (`{pos,date,value,ts}`), `moves` rozdzielenia z puli (`amount` ujemny = wypłata z pozycji do puli).
- **Wpłaty żyją tylko w Historii.** Pula „Do rozdzielenia” (`invPool`) = operacje `type:'inwest'` z `S.ledger` od `S.inv.from` minus `moves`. Nie twórz osobnej listy wpłat — przycisk „+ Wpłata” dopisuje wiersz do `S.ledger`.
- Wartość pozycji (`invStat`) = ostatnia wycena + rozdzielenia po niej (wg daty i `ts`); wynik liczony od „wpłacono dotąd” (`base`), a bez niego od pierwszej wyceny. `invTotal()` = pozycje + pula; tę jedną liczbę pokazuje widget w Celach (`invWidget`).
- Dawna „Rezerwa 2. rzędu” (`goals.assets`) i konta typu „inwestycja” są przenoszone do `S.inv.pos` w `invMigrate` (stałe id `as-…`/`p-…`); `goals.assets` zostaje puste — nie dodawaj tam nic paczką.
- Rata długu: odhaczenie w Płatnościach (lub auto) i operacja z Historii oznaczona jako „rata” to jedna płatność — `ledSetDebt` zastępuje odhaczenie zdarzeniem podpiętym pod operację (`l.dev`), a odhaczenia raty podpiętej nie da się zdjąć z listy Płatności.
- `dupPairs()` wykrywa wydatek wpisany ręcznie i ten sam zaksięgowany z wyciągu (ta sama kwota, ±3 dni); karta „Możliwe duplikaty” na Starcie i w Historii łączy je (`dupMerge`) albo zapamiętuje, że to dwa różne (`S.dismissed['dup:…']`).
- Zakup z Potrzeb można podpiąć pod operację („Więcej ustawień” → „To zakup z Potrzeb”): `buys[].lid`.
- Dolny pasek ma 8 zakładek i na wąskim ekranie przewija się w bok; nową zakładkę dopisuj do `TABS`, `VIEWS` i (jeśli nie jest miesięczna) do listy w `headerHTML`.

## Formularz operacji (`composer`)

- Układ: etykieta po lewej, pole na całą szerokość. „z” to lista kont (`ledBanks()` + „+ nowe konto…”); w przelewie „do” to lista: moje konta oraz grupa „Karty i kredyty — spłata” (konta z podpiętym długiem i długi bez konta jako `d:<id>`).
- Wybranie karty lub kredytu jako celu przelewu = spłata: `ledSetDebt` zmniejsza dług o kwotę operacji (i aktualizuje się przy zmianie kwoty lub celu). W trybie karty (`S.card.on`, `S.card.debt`) spłata najpierw pokrywa wyciągi (`cardPays` z `lid`), reszta idzie w dług.
- Plan wydatku: pole wyboru „dodaj do planu wydatku” (`planOn`) i dopiero wtedy lista planów.

## Impulsy, przegląd przesuwaniem, przyciski arkusza

- Impuls: `l.imp` w `S.ledger` (źródło prawdy dla operacji z Historii) i `e.imp` w `S.expenses` (`ledSyncAll` kopiuje l→e, `expToLed` e→l). Oznaczanie: formularz operacji, edycja ręcznego wydatku, przycisk w przeglądzie tygodnia. Kolor `--imp` (pomarańcz) jest tylko dla impulsów. `impCard(ym)` we Wnioskach sumuje `impOf(ym)` i rysuje 6 okresów; filtr „Impulsy” w Historii.
- Przegląd tygodnia (`revQueue`): wydatki z bieżącego okresu i ostatnich 7 dni bez flagi `e.sw` (przesunięte) oraz świeży import (`src && !rev`). Przesunięcie: w lewo zachcianka, w prawo potrzeba, w dół oszczędności, w górę „inne” (`b:'o'`, `monthStats().o`; nie wlicza się do oszczędności).
- `sheet()`: stopka to „Wróć” (`onBack`, tekst) · „Anuluj” (obrys) · główna akcja; usuwanie jest osobnym przyciskiem pod stopką.
- Pasek na telefonie: 5 zakładek naraz (20% szerokości), reszta po przesunięciu; `navEdges()` dodaje cień po stronie, gdzie jest ciąg dalszy.

## Licznik na Starcie

**Układ Startu (po audycie UX z 15.12.2026 — nie rozbudowuj go z powrotem).** Start to tylko: `heroCard` (do wydania + limity), `urgentCard` (płatności zaległe i na 7 dni, z wpływami; pełna lista `paymentsCard` jest w Długach), `todoCard` (jedna lista „Do zrobienia” = `notifs()` bez płatności — zastąpiła osobne karty weryfikacji, przeglądu tygodnia, duplikatów, wniosków i nadwyżki; ta sama lista pod dzwonkiem), `quickCard`, `cashCard`, `recentCard` (z przyciskiem „impuls” przy każdym wydatku, `ACT.impTog`, i sumą impulsów okresu). `calcCard` („Wpływy i wydatki okresu”) i `periodFoot` są w Budżecie, `cardCard` w Długach. Kropki na zakładkach i przy Ustawieniach usunięte — jedyny licznik to dzwonek. Nowa sprawa dla użytkowniczki = nowy wiersz w `notifs()`, nie nowa karta na Starcie.

**Zakładka Płatności (`vPlatnosci`, `payCal(ym)`).** Kalendarz okresu: zaległe, potem dni po kolei z wierszami `payRow` i „saldo po” = konto do wydatków − płatności liczone w `payDue` (`payCounts`) + wpływy z dat po dziś; zaległe schodzą „dziś”. Pozycje bez terminu są w osobnej karcie z `ACT.payDays` (jeden arkusz, dzień miesiąca dla każdej — zapisuje `day` w źródle). Niezmiennik: `payCal(ym).end === cashNow().period` (jest w teście). Stuknięcie płatności otwiera `payEdit` z historią (`payHist`: 12 okresów z `months[].fixed`/`paid`, rat z `debtEvents`, wpłat na cel, rachunków z rezerwy). `paymentsCard` nie jest już używana w widokach (Start ma `urgentCard`, Długi nie pokazują listy). Kolejność zakładek: Start, Płatności, Budżet, Historia, Długi — te pięć widać na telefonie bez przewijania paska. Na komputerze pozostałe (Transakcje, Cele, Inwestycje, Potrzeby) są pod przyciskiem „Więcej” (`.navmore`/`.navx`, `ACT.navMore`); pasek w nagłówku pokazuje tam tylko „do wydania w okresie”, bo trzy kwoty nie mieszczą się obok nawigacji.

**Nawigacja (etap 3 audytu, 16.12.2026).** Zakładki: Start, Płatności, Budżet, Historia, Długi + „Więcej” (Cele, Inwestycje, Potrzeby) — na komputerze rozwijane menu, na telefonie arkusz (`ACT.navMore`, `sheet({noFoot:true})`). Zakładki „Transakcje” już nie ma: jej treść to segmenty Historii (`U.h.seg`: `ops` Operacje, `wnioski` = dawny Skrót + Wnioski, `plany`, `ubezp`, oraz pomocniczy `kafle` — kafelki wydatków wg koszyków, bez własnego przycisku, otwierany z wniosków). `ACT.txSeg` zostało jako tłumacz starych nazw; `#transakcje` w adresie prowadzi do Historii → Wnioski. Nie dodawaj dziewiątej zakładki — nowa treść idzie do istniejącej albo pod „Więcej”.

**Jeden model budżetu.** Budżetem są limity kategorii. `budgetCard` („Kategorie”), kafelki na Starcie i „Wydatki wg kategorii” pokazują to samo: `c.manual` na tle `c.varLimit`; opłaty stałe są osobną linijką („+ opłaty stałe: zapłacono X z Y”), nie częścią paska. `bilansCard` („Czy plan mieści się we wpływach”) pokazuje plan i — pod nagłówkiem „Co zmienia plan w tym okresie” — dojście do wiersza „Wpływy okresu minus wydatki okresu” (`periodCalc().after`; nie nazywaj go prognozą ani nie koloruj na czerwono — to nie stan konta, a użytkowniczka wzięła go za sprzeczny ze Startem); `calcCard` jest zwinięta (`details.fold`, `data-open="calc"`). Podział potrzeby/zachcianki/oszczędności (`splitCard`) i średnie (`avgCard`) są opisem w Historii → Wnioski, nie drugim budżetem („Cel”, nie „Plan”).

**Limity do poprawy (`limFix`, `limFixCard`, `ACT.limSet/limEdit/limSkip/limGo`).** Tylko bieżący okres. Typy: `over` (przekroczony teraz), `low` (średnia z zamkniętych okresów > 115% limitu), `high` (min. 2 okresy, średnia < 60% limitu), `none` (bez limitu: wydane ≥ 100 zł teraz albo średnio przy min. 2 okresach). Propozycja zaokrąglona w górę do 50 zł; „Zostaw” zapisuje `S.dismissed['limfix:<kat>:<okres>']`. Wiersz w `notifs()` prowadzi do `#limity` w Budżecie.

**Jedna prawda o kwotach.** „Do wydania” (`cashNow().period`) to liczba, na której opiera się Start, pasek w nagłówku i kafelki szybkiego wydatku (`limSplit(b,cn)` — ten sam podział co w `heroCard`). „Do zapłacenia” w `heroCard` i w nagłówku `paymentsCard` liczy to samo (`payDue()` = `periodCalc().pending`: raty, opłaty stałe, wpłata na cel; spłata wyciągu karty, rachunek z rezerwy i płatności regularne są na liście, ale poza sumą). Wynik planu (`bilansCard`, „Czy plan mieści się we wpływach”) jest tylko w Budżecie.

**Prosty język.** Okres rozliczeniowy nazywaj okresem (`perLabel`, `wOk('miesiącu','okresie')`), nie miesiącem. Nie używaj: „faza” (→ „etap”), „koszt stały” (→ „opłata stała”), „limit zmienny”/„wydatki zmienne” (→ „limit”/„wydatki”), „próg” karty (→ „warunek karty”), „lawina” (→ „kolejność spłat”), „tip” (→ „wskazówka”), pierwszej osoby aplikacji („liczę”, „policzę”), „wyliczenie”, „bilans bazowy”, „poza obiegiem”, „słoik” (→ „Cel dodatkowy” albo nazwa celu), „lawina”, „weryfikacja” (→ „do sprawdzenia”), „zaksięgować” (→ „dodać do budżetu”), „nie liczę”. Opłata stała niezapłacona to „do zapłaty”. Szacunek: „w tym tempie wydasz ok. X — o Y ponad limit”.

`heroCard` w bieżącym okresie z podaną kotwicą pokazuje jako główną liczbę **do wydania do końca okresu** (`cashNow().period`), pod nią rachunek w trzech wierszach (na koncie do wydatków + jeszcze wpłynie − do zapłacenia = do wydania), sumę wpływów okresu, a osobno sekcję „Limity kategorii” (limity razem / wydano / zostało w limitach) z jednym zdaniem, czy limity mieszczą się w pieniądzach. Użytkowniczka uznała poprzedni układ (stan konta jako główna liczba + „Gdybyś wykorzystała wszystkie limity” + drobny przypis) za zagmatwany — nie wracaj do niego. Gdy `after<0` (limity bez pokrycia), kwota „do wydania” jest rozdzielana na kategorie po kolei według `settings.catPrio` (lista id kategorii, ustawiana paczką; raty i opłaty stałe są odjęte wcześniej, zawsze w całości) i wiersz kategorii pokazuje „możesz wydać X” obok „w limicie Y”. Poniższy opis dotyczy wyliczeń: `heroCard` liczy **realny stan konta do wydatków**: `accBal(mainAcc())` = kotwica `accounts[].bal={date,amount}` (podaje ją użytkowniczka przez „zmień stan konta”, `ACT.balEdit`) plus operacje z Historii po tej dacie; konto wskazuje `settings.mainAcc`. Pod spodem „Gdybyś wykorzystała wszystko” = stan konta + wpływy planowane do końca okresu − niewykorzystane limity − `periodCalc().pending`. Bez kotwicy licznik wraca do `periodCalc().free`. Łuk (`gaugeCats`) dzieli wydatki zmienne na kategorie w kolorach `CC(i)` (20 kolorów + szary), a lista pod nim wyróżnia kategorie z niewykorzystanym limitem i podaje dokładną kwotę. `catAvg(id)` (średnia z 3 pełnych okresów od `settings.estFrom`) włącza się sama, gdy są 3 pełne okresy rzetelnych danych — wtedy lista pokazuje „zwykle X”.

## Szybki wydatek z licznika

Przycisk „+ Wydatek” w łuku na Starcie (`ACT.heroAdd`) dodaje od razu operację do `S.ledger` na koncie do wydatków z `man:true` (wpisana ręcznie, czeka na wyciąg) i `at` (znacznik czasu), więc `accBal` spada od ręki — także dla operacji z dnia kotwicy dodanych po niej. Gdy przyjdzie ta sama operacja z wyciągu (ta sama kwota, ±3 dni, dokładnie jeden kandydat), `dupAuto` usuwa ręczną, przenosi jej kategorię i opis na wiersz z wyciągu i zapisuje to w `S.dupLog` (`row`), skąd da się ją przywrócić. Przy kontroli wyciągów sprawdź wiersze `man`, które nie znalazły pary.

## Plan faz: postęp i wskazówki; wnioski „przeczytane”

- `phaseProg()` liczy postęp planu: każda z 4 faz to 25% (długi — spłacona część salda względem `original`; poduszka — do progu 3, potem 6 miesięcy). Pasek w Celach (`roadStrip`) pokazuje sumę i procent przy każdym kroku.
- `phaseGuide(n)` generuje wskazówki dla fazy z danych ostatniego pełnego okresu (przed `settings.estFrom` — okresu w toku): saldo i oprocentowanie długów, faktycznie zapłacone raty i nadpłaty, nadwyżka okresu, kategorie ponad limit, tempo i liczba miesięcy, próg poduszki względem realnych kosztów. Żadnych tekstów na sztywno o kwotach — wszystko liczy się przy renderze.
- Wnioski (`insCard`): stuknięcie (`insGo`) zapisuje `S.insRead[id]`, przenosi do miejsca, którego wniosek dotyczy (Budżet, lista transakcji, wykres), i gasi oznaczenie „nowe”; przeczytane zostają na liście przygaszone. Trwałe ukrycie to nadal `S.dismissed` (przycisk ×).

## Dochód z faktury

Źródło dochodu z `i.fv={tax,zus}` (pole wyboru w edycji dochodu) działa „z faktury”: w Budżecie → Dochód użytkowniczka wpisuje kwotę FV za okres (`months[ym].fv[id]`, `ACT.fvEdit`). `income(ym)` liczy „na rękę” = FV − `tax`% − `zus`; do wysokości planu (`i.amount`) to stały wpływ, reszta trafia do `income().auto` i `extra` jako automatyczna nadwyżka (widzi ją też `surplusInfo`). Bez wpisanej faktury obowiązuje plan. ZUS jest u niej osobnym kosztem stałym — potrącenie `zus` zostaje 0, żeby nie liczyć go dwa razy.

## Dwie liczby gotówki, konta, pasek wpływów

- `cashNow()` zwraca obie liczby, o które prosiła użytkowniczka: `total` — suma sald kont z podaną kotwicą (konta i oszczędności, bez długów) oraz `period` — **do wydania w tym okresie rozliczeniowym** = stan konta do wydatków + wpływy planowane do końca okresu − zaplanowane niezapłacone. `after` = `period` − niewykorzystane limity. Pokazuj zawsze obie; nie zastępuj jednej drugą (suma kont jest w wierszu „Na koncie do wydatków” i w karcie Konta).
- Te liczby są w liczniku na Starcie i w nagłówku każdej innej zakładki (`balChip`: wiersz pod nagłówkiem na telefonie, plakietka w pasku na szerokim ekranie).
- `cashCard()` na Starcie: konta z saldami, „Razem na kontach”, konta bez salda w rozwijanej liście; saldo ustawia `ACT.balEdit({acc})`.
- `flowBar(b,pc)` na górze „Wyliczenia okresu”: raty, koszty stałe i rezerwy, wydatki zmienne, zaplanowane niezapłacone, reszta — w procentach wpływów okresu.
- W Budżecie kategoria bez limitu zmiennego ma przycisk „+ Dodaj limit” (`ACT.limitAdd`), który dopisuje pozycję `type:'var'`.

## Wyliczenie okresu (Start)

**Zasada użytkowniczki (2026-12-01): do rachunku wchodzi tylko to, co oznaczone jako zapłacone.** `periodCalc(b,ym)` liczy wynik okresu z zapłaconych rat (`payments().paid`), zapłaconych kosztów stałych (`fixPaid`: podpięte w Historii, odhaczone w Płatnościach albo z kwotą wpisaną w oknie pozycji), wpłaconego słoika, rezerw, całego budżetu zmiennego i jednorazowych. Niezapłacone pozycje planu są w `pending` i pokazują się osobno („po ich zapłaceniu zostanie…”) — nie odejmuj ich od głównej liczby. `calcCard` bierze liczby wyłącznie z `periodCalc`; licznik na górze — patrz „Licznik na Starcie”.

`calcCard(b,ym)` to zawsze rozwinięta, pełna lista dla okresu z nagłówka: każdy wpływ, każda rata, każda kategoria i każda pozycja budżetu (także zerowa), słoik, wynik oraz to, co odłożone poza rachunkiem (nadpłaty, poduszka, inwestycje). Liczby muszą zgadzać się z licznikiem w `heroCard` (ten sam wzór na `free`). Nowy rodzaj pozycji w modelu = nowy wiersz tutaj; nie chowaj tej listy w `<details>` — użytkowniczka chce ją widzieć w całości co miesiąc.

## Jednorazowe i automatyczne czyszczenie duplikatów

- Wydatek jednorazowy: `l.once` / `e.once` (kopiowane jak `imp`). `budget()` nie dolicza go do `manual` kategorii (nie psuje limitów), tylko do `b.once`; licznik na Starcie i „Wyliczenie okresu” odejmują `b.once` osobnym wierszem „Jednorazowe”.
- `dupAuto()` po starcie (po synchronizacji), po paczce od Claude i po „Zaksięguj wszystkie” łączy pary z `dupPairs()` oznaczone `sure`: jednoznaczne (po jednym kandydacie z każdej strony) i dodatkowo z nieokrągłą kwotą, zgodną nazwą albo tym samym dniem i kategorią. Każde połączenie trafia do `S.dupLog` (`{id,at,e,l,title,was}`) i da się je przywrócić (`dupRestore`, zapisuje też `S.dismissed`, żeby para nie wróciła). Niepewne pary zostają w karcie „Możliwe duplikaty”.
- W danych z wyciągów wysłanych paczkami (r26-0001…r26-1016) nie ma zdublowanych operacji — sprawdzone 2026-12-01; identycznie wyglądające wiersze mają różne salda (`k`).

## Potrzeby = zużycie, nie zakupy

Decyzja użytkowniczki (2026-12-01): w Potrzebach nie wpisuje się zakupów ani cen, żeby nie dublować Historii. `n.buys[]` to **otwarcia opakowań** (`{id,date,qty?,end}`): „Otworzyłam” (`needBuy`) zaczyna opakowanie i zamyka poprzednie, „Skończył się” (`needEnd`) ustawia `end`. `needStat` liczy średni czas zużycia (`avgDays`) i przewidywany koniec. Cena opakowania jest opcjonalna — `n.price` ustawia operacja z Historii oznaczona „To zakup z Potrzeb”. Daty przesuwaj przez `addDays(d,n)`; `new Date(dayNum(d)*864e5)` daje dzień później.

## Plik dla Claude w czacie i „plik zmian”

Ustawienia → „Praca z Claude w czacie” → „Pobierz plik dla czatu” zapisuje `finanse-dla-claude-RRRR-MM-DD.md` (`chatDoc()`): wynik okresu z `periodCalc`, wpływy, długi, budżet z pozycjami, cele, inwestycje, konta, plany, operacje z bieżącego i poprzedniego okresu (z `id`) oraz sekcję „Format pliku zmian” (`CHAT_SPEC`). Użytkowniczka trzyma ten plik w projekcie na claude.ai i pracuje tam na bieżąco.

Rytm: Claude w czacie oddaje jej `zmiany-RRRR-MM-DD.json` (`{note, ops}` w formacie paczki). Ona przynosi ten plik **i wyciągi** tutaj. Zanim wyślesz go przez `tools/sync.mjs push`: sprawdź każdą operację z wyciągami i z aktualnym stanem (poproś o świeży eksport, jeśli go nie masz), odrzuć zmiany sald długów i pól technicznych (`dev`, `exp`, `k`, `lid`), a rzeczy opisane słowami w `note` zrób sam. Gdy zmieniasz model danych albo operacje paczek, zaktualizuj `CHAT_SPEC` — to jedyna instrukcja, jaką widzi Claude w czacie.

## Podział operacji na kategorie

`l.split=[{cat,amount,note,b}]` (kwoty dodatnie, suma = kwota operacji bez znaku; `b` — koszyk części) rozbija jedną operację z Historii na kilka wpisów budżetu: `ledSyncAll` tworzy po jednym wpisie w `S.expenses` na część (`id='x'+id+'~'+i`, `part:i`) zamiast pojedynczego. Edycja takiego wpisu z listy transakcji zmienia część (`expToLed`), usunięcie — usuwa część. Podgląd i „Usuń podział” są w „Więcej ustawień”; podziały przychodzą paczką (np. koszyki Allegro rozpisane w czacie). Zakupy opłacone voucherem nie wchodzą do budżetu — przy częściowej płatności kartą dzielę proporcjonalnie tylko kwotę z karty.

Użytkowniczka rozbija kwotę także sama (`splitOpen`, okno „Rozbij kwotę”): w przeglądzie tygodnia (przycisk na karcie), w edycji transakcji z listy i w Historii (formularz operacji → „części”, „Więcej ustawień”). Wpisuje kwoty części, ostatni wiersz „Reszta” liczy się sam; każda część ma opis, kategorię i koszyk.

- Operacja z Historii dostaje `l.split` (`splitApply`); koszyk części żyje w `q.b` — `ledSyncAll` kopiuje go na wpis, `expToLed` zapisuje z powrotem po przesunięciu karty. Część z koszykiem „oszczędności” zachowuje kategorię (nie wypada z budżetu).
- Wydatek wpisany ręcznie (bez `lid`) jest zastępowany osobnymi wpisami z `sp:true`. Taki podział nie sparuje się już sam z operacją z wyciągu po kwocie — przy kontroli wyciągów sprawdź wpisy `sp`.
- Część bez wybranego koszyka („przesunę kartę”) wraca do kolejki przeglądu jako osobna karta; część z koszykiem dostaje `sw:true`. Części nie uczą reguł sprzedawcy (`S.learn`).
- W przeglądzie podział jest wpisem w `RV.hist` (`split:1`), więc „Cofnij” zdejmuje go w kolejności; poza przeglądem cofa go przycisk w komunikacie (`splitUndo` ze zrzutu `splitSnap`).
- `dupAuto` przenosi podział z ręcznej operacji (`man`) na wiersz z wyciągu razem ze znacznikami części.

## Regularne płatności

Operacja z `l.rec={days}` (pole „regularna” w formularzu operacji albo „Regularna płatność” w „Więcej ustawień”) tworzy serię po tytule (`recSeries`, klucz `mkey(title)`). `recPayments(ym)` dokłada ją do `payments(ym)` w okresie, w którym wypada kolejny termin (ostatnia operacja serii + `days`); operacja z wyciągu o tym samym tytule w tym okresie odhacza ją sama (`auto`), ręczne odhaczenie zapisuje `months[ym].paid['rec-'+klucz]`. Seria z `fx` na koszt stały, który ma dzień płatności, nie jest dublowana. Regularne płatności nie wchodzą do `periodCalc` — to lista kontrolna, nie pozycja budżetu.

## Płatności: lista i okno pozycji

Prośba użytkowniczki (2026-12-02): w Płatnościach mają być wszystkie regularne płatności w okresie, w którym trzeba je opłacić; stuknięcie pozycji zmienia nazwę, kwotę i termin, a kratka tylko oznacza zapłacone.

- `payments(ym)` zwraca każdy koszt stały (`type:'fix'`), także bez dnia płatności (na końcu listy, „bez daty”). Koszt stały jest „zapłacony” tak samo jak w `budget()`: odhaczony (`m.paid`), podpięty w Historii (`m.fxAuto`, wtedy `auto`) albo z kwotą w `m.fixed`. Seria regularna z `fx` na koszt stały nie jest dublowana.
- Wiersz to `div.pay` z dwoma celami: `label.ckl` (kratka, `CHG.pay` → `togglePay`) i `button.payb` (`ACT.payEdit`). Nie wracaj do `<label>` na cały wiersz.
- `ACT.payEdit({key,ym})`: nazwa trafia zawsze do źródła (`debts[].name`, `items[].name`, `goals.jar.name`, a dla serii regularnej do `S.recNames[klucz]`). Kwota i termin — zależnie od pola „Zmiana dotyczy”: „tego okresu i kolejnych” zmienia źródło (`payment`/`amount`/`bill`/`monthly` i `day`; w przyszłym okresie pozycja budżetu dostaje `nextAmount`/`nextFrom`), „tylko tego okresu” zapisuje `months[ym].due[klucz]={amount,date}`. Dla serii regularnej zawsze `due` (kolejne terminy liczą się z ostatniej operacji) plus pole „co ile dni”.
- `due` czytają `itemAmt(it,ym)` (więc budżet, wyliczenie okresu i licznik widzą kwotę okresu) oraz `payments()` (termin i kwota niezapłaconej pozycji). Klucze jak w `payments()`: `i:<id>`, `d:<id>`, `r:<id>`, `jar:x`, `rec:<klucz>`.
- Zapłaconej pozycji zmiana kwoty poprawia zapis: zdarzenie raty lub słoika jest zastępowane, `m.fixed`/`reservePays` nadpisywane. Kwota jest zablokowana, gdy pochodzi z operacji w Historii (rata z `l.dev`, koszt z `fxAuto`); seria odhaczona wyciągiem otwiera tę operację; spłata karty i wpływy nie mają tego okna (wpływ otwiera edycję dochodu).

## Wygląd (warstwa v3)

- Bazą jest ciemny motyw (`settings.theme:'dark'`, jednorazowe przełączenie przez `themeV`); jasny nadal działa i każdą zmianę stylu trzeba sprawdzić w obu.
- Każda zakładka ma własny akcent: zmienne `--h-<zakładka>` (osobne wartości dla jasnego i ciemnego), a `render()` ustawia `html[data-tab]`, które podstawia je pod `--accent`. Komponenty korzystają wyłącznie z `--accent` — nie wpisuj kolorów zakładek na sztywno. Bursztyn (`--warn*`, „do weryfikacji”) i czerwień (`--danger*`) są zarezerwowane dla stanów. Nowa zakładka = nowa zmienna `--h-…`, reguła `html[data-tab=…]` i `.nav button[data-tab=…]{--tc}`.
- Stałe elementy języka: poświata strony i pierwszej karty w kolorze zakładki, kropka akcentu przed tytułem karty, paski postępu z segmentów (`.bar`), przyciski-pigułki, pływająca szklana nawigacja (na telefonie same ikony, podpis tylko przy aktywnej), łuk z segmentów `gauge()` na Starcie.
- Okna (`<dialog id="sheet">`, jedyne w aplikacji) wysuwają się od dołu animacją `sheetUp` z lekkim przebiciem; na szerokim ekranie `sheetPop`. Zamknięcie jest natychmiastowe celowo — wiele akcji zamyka okno i od razu otwiera następne.
- Karta „Budżet” ma łagodne, gładkie paski (`.bar.soft`) w kolorze kategorii z procentem i „kwota / limit”; segmentowe paski zostają w pozostałych miejscach.
- Style tej warstwy są na końcu `<style>` (od komentarza „Warstwa wizualna v3”) i nadpisują wcześniejsze reguły — dopisuj tam, nie wyżej.

## Karta kredytowa

Tryb „płacę kartą i co miesiąc spłacam cały wyciąg” (`S.card`, `S.cardPays`).

- Wydatek z `card:true` i stała pozycja budżetu z `card:true` liczą się do obrotu karty. Do budżetu wchodzą w dniu zakupu; spłata wyciągu to przelew, nie wydatek.
- Cykl wyciągu nosi nazwę miesiąca, w którym się zamyka (`card.close`, puste = koniec miesiąca). Termin spłaty: pierwszy dzień `card.due` po zamknięciu.
- Stałe pozycje „kartą” liczą się od `card.since` (dzień włączenia trybu) i są wliczane z góry.
- Wpis w `cardPays` z `full:true` zamyka wyciąg; bez niego to wcześniejsza spłata zmniejszająca kwotę do zapłaty.

## Tabela miesiąca

Budżet → „Pobierz tabelę miesiąca” zapisuje `finanse-RRRR-MM-tabela.csv` (średnik, przecinek dziesiętny, UTF-8 z BOM): każdy zakup, koszt stały, rezerwa, rata, nadpłata, wpłata i wpływ w osobnym wierszu, z pustymi kolumnami „Powtarzalne (tak/nie)” i „Uwagi” oraz `ID` wpisu.

Rytm ustalony z użytkowniczką: co miesiąc poprawia tabelę w arkuszu i wgrywa ją w rozmowie. Cel analizy to wyłapanie powtarzalnych zakupów (np. chemia domowa), zaplanowanie ich z góry i rozłożenie kosztów w czasie. Poprawki do istniejących wpisów odsyłaj paczką po `ID`. Wgrana tabela to jawne dane — nie trafia do repozytorium.

## Synchronizacja urządzeń

Dwukierunkowa, między urządzeniami użytkowniczki (`CLOUD`, `cloudSync()`). Cały stan `S` jest szyfrowany AES-GCM kluczem z hasła (PBKDF2) i zapisywany jako `dane.json` w jej **osobnym, prywatnym repozytorium** przez GitHub API. Token, klucz i znacznik `base` leżą w localStorage pod `finanse-domowe-v1-chmura`, poza plikiem z danymi.

- Claude nie zna hasła i nie czyta tych danych — tak wybrała użytkowniczka. Nie proś o hasło ani token.
- Reguła: stan z drugiej strony jest przyjmowany tylko wtedy, gdy lokalny nie zmienił się od ostatniej zgodności (`S.updatedAt === base`). Gdy zmieniły się obie strony, aplikacja pyta, którą wersję zostawić, a drugą zapisuje pod `finanse-domowe-v1-kopia-sync`.
- Nieudane odszyfrowanie nigdy nie może kończyć się zapisem do repozytorium.
- `save(false)` nie zmienia `updatedAt`, więc nie wyzwala wysyłki. Formularz, który nie powinien oznaczać danych jako zmienione, musi zwrócić `false` z `onSubmit` i zamknąć się sam.

- Token GitHuba wygasa (błąd `token jest nieważny lub wygasł`, HTTP 401 — to nie jest sprawa hasła). Ustawienia → „Zmień token” (`ACT.cloudToken`) sprawdza nowy token zapytaniem GET i podmienia tylko `CLOUD.token`; `key` i `base` zostają, więc hasło nie jest potrzebne. Nie radź rozłączania połączonego urządzenia — po „Rozłącz” klucz znika i zostaje tylko hasło.

### Kolejne urządzenie (link + kod)

Ustawienia → „Dodaj urządzenie” na urządzeniu już połączonym (`ACT.cloudAdd`, `linkMake`): repozytorium, token i klucz szyfrowania są szyfrowane AES-GCM kluczem z jednorazowego 8-znakowego kodu (PBKDF2) i pokazane jako link `…/#polacz=<dane>` (bez kodu QR — użytkowniczka go nie chce). Nowe urządzenie otwiera link albo wkleja go w Ustawienia → „Mam link z innego urządzenia” (`ACT.cloudJoin`, `linkOpen`) i wpisuje kod; dalej działa zwykłe `cloudConnect`.

- Link bez kodu niczego nie odblokowuje; kod nigdy nie trafia do linku ani do schowka. Każde otwarcie okna tworzy nowy link i kod.
- `linkTake()` przy starcie i przy `hashchange` zapamiętuje dane z `#polacz=` i od razu usuwa je z adresu. Nie dopisuj niczego, co zostawi ten fragment w historii albo wyśle go dalej.
- Aplikacja z ekranu początkowego iPhone’a ma osobną pamięć niż Safari — tam link trzeba wkleić w aplikacji (kliknięty link otwiera Safari).
- Przy pierwszym połączeniu (`CLOUD.base` puste) okno „Różne dane na urządzeniach” domyślnie proponuje dane wspólne, nie lokalne.
- Kanał „Zmiany od Claude” jest osobny: nowe urządzenie dostaje zmiany przez synchronizację, a własne parowanie (kod `finanse-klucz:…`) jest opcjonalne.

## Zmiany od Claude (`sync/`)

Kanał jednokierunkowy: Claude → aplikacja. Aplikacja przy otwarciu pobiera `sync/index.json`, odszyfrowuje paczki o numerze wyższym niż `S.sync.last` i wykonuje ich operacje. Paczka to lista operacji, nie cały stan, więc lokalne zmiany użytkowniczki zostają.

Żeby poznać aktualny stan danych, poproś o niego (Ustawienia → „Kopiuj dane” lub plik) — aplikacja niczego nie wysyła sama.

### Praca z kanałem

1. Parowanie (raz na urządzenie): użytkowniczka wkleja kod `finanse-klucz:…` → `node tools/sync.mjs device '<kod>' <nazwa>` → commit `sync/index.json`.
2. Wysyłka: zapisz paczkę **poza repozytorium**, np. `{"note":"3 wydatki z 12.11","ops":[…]}` → `node tools/sync.mjs push /ścieżka/paczka.json` → commit i push katalogu `sync/`.
3. `note` pokazuje się w aplikacji jako komunikat „Od Claude: …” z przyciskiem „Cofnij”.

Urządzenie, które nie ma klucza do paczki (sparowane później), a ma włączoną synchronizację urządzeń, **nie przeskakuje jej**: czeka (`SY.wait`), aż zastosuje ją urządzenie sparowane wcześniej i stan przyjdzie synchronizacją. Inaczej przesunięty `S.sync.last` rozszedłby się po urządzeniach i paczka przepadłaby. Bez synchronizacji urządzeń takie paczki są pomijane jak dawniej. Wyjście awaryjne: „Pomiń tę paczkę” w karcie.

Wadliwa paczka (np. ścieżka do nieistniejącego elementu) nie zostanie zastosowana i zablokuje kolejne. Naprawa: usuń jej numer z `updates` w `sync/index.json` i wyślij poprawioną.

### Operacje

Każda operacja musi dać ten sam wynik przy ponownym wykonaniu (stary plik danych + te same paczki). Dlatego nowe elementy zawsze dostają stałe, unikalne `id` (np. `cl` + data + numer).

| Operacja | Przykład |
| --- | --- |
| `upsert` — dodaje lub aktualizuje element listy po `id` | `{"op":"upsert","path":"expenses","value":{"id":"cl261112a","date":"2026-11-12","amount":10,"cat":"zycie","note":"…","card":true}}` |
| | nadwyżka: `"path":"months.2026-11.extras"`, wartość `{id,amount,src,date,note}` |
| `set` — ustawia pole | `{"op":"set","path":"card.due","value":14}`, `"path":"items[p19].card"`, `"path":"debts[revolut].payment"`, `"path":"months.2026-12.inc.uop"` |
| `remove` — usuwa pole lub element listy | `{"op":"remove","path":"expenses[cl261112a]"}` |
| `debtEvent` — rata lub nadpłata; zmienia saldo długu | `{"op":"debtEvent","id":"cl261112b","debt":"revolut","kind":"nadplata","amount":100,"date":"2026-11-12"}` (`"kind":"rata"` wymaga `"ym"`; `"del":true` cofa) |
| `goalEvent` — wpłata/wypłata poduszki (`cushion`) lub słoika (`jar`) | `{"op":"goalEvent","id":"cl261112c","goal":"jar","amount":50,"date":"2026-11-12","note":"…"}` |

W ścieżce `lista[id]` wskazuje element listy po jego `id`. Sald długów i celów nie ustawiaj przez `set`, jeśli zmiana wynika z wpłaty — użyj `debtEvent` / `goalEvent`, żeby została w historii.
