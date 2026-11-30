# Crowd

**Turn any room into a live audience: everyone votes, answers and writes from their own phone, and the BUSY Bar shows the results.**
No app to install and no account. Guests scan the QR code on the back, a web page opens, and their taps reach the bar in a few seconds.

<p align="center">
  <img src="docs/img/hero.png" alt="A quiz on a BUSY Bar: the front shows the timer and four coloured vote columns, the back shows the question with live bars" width="504">
</p>

[BUSY Apps catalog](https://apps.busy.app/) · Category: Social · Five languages

## At a glance

- 📱 **Any phone joins**: scan the QR code, no app, no account, no sign-up.
- 🗳️ **Three modes**: Poll, Quiz and a moderated message Wall.
- 👥 **Made for a room full of people**: dozens of phones at once; the quiz ranks up to 60 players.
- 🛡️ **The host stays in control**: each wall message waits for OK before it shows.
- 🌍 **English, French, Spanish, German and Italian**, on the bar and on the phone page.
- 🔒 **Private rooms**: every bar makes its own random room; nothing is stored apart from the bar's room and its last wall messages.

## Why it works on a BUSY Bar

A live poll needs a big shared screen and a way for everyone to answer. The BUSY Bar's **back** is the shared screen: it shows the QR code, the question and the results. Its **front** faces the host or the stage, with the timer, the coloured vote columns and how many messages are waiting. The phones in the room do the rest.

## The three modes

| Mode | Front | Back |
| --- | --- | --- |
| **Lobby.** The back shows the QR code and how many phones have joined; the wheel picks a mode. | ![Front: Quiz, START: go](docs/img/front-lobby.png) | ![Back: QR code, Crowd, scan to join, 5](docs/img/back-lobby.png) |
| **Quiz.** START opens the question: 3, 2, 1, then four colours, four answers and the timer. It then plays by itself, like a game show: the answer, the scores, the next question. | ![Front: 00:11 and four vote columns](docs/img/front-quiz-live.png) | ![Back: Capital of Australia? with live bars](docs/img/back-quiz-live.png) |
| **The answer.** When the time is up, the right answer lights up. | ![Front: the blue column stays lit](docs/img/front-quiz-answer.png) | ![Back: Canberra 60%](docs/img/back-quiz-answer.png) |
| **Leaderboard.** Fast right answers score up to 1000 points. | ![Front: Alice 450](docs/img/front-leaderboard.png) | ![Back: leaderboard, Alice 950](docs/img/back-leaderboard.png) |
| **Wall.** Messages wait for the host: OK shows one, START skips it. | ![Front: 2 waiting](docs/img/front-wall-queue.png) | ![Back: Chloe: Happy birthday Emma! Best party ever](docs/img/back-wall-message.png) |

**Poll** works like the quiz without a right answer: open the vote, watch the bars grow, close it when you like, or let it close by itself after 30 s, 1 or 2 minutes.

**The auto quiz.** Press START once: each question shows 3-2-1 (everyone reads it, nobody gets a head start), the vote, the right answer for 5 seconds, the scores for 6 seconds, then the next question, up to the final scores. The phones show the same countdowns. START or OK skips ahead; the organiser's phone can pause it to talk and resume it; a setting turns it off.

## How to use it

1. Optional: in the app's settings, write your questions, the event name and the language.
2. Open Crowd. Guests scan the QR code on the back.
3. Turn the wheel to choose a mode, press START, and follow the hints at the bottom of the back.

### Writing questions

The poll and the quiz each have their own list: up to 8 questions each, one per field, with 2 to 4 answers separated by `|`. Poll questions show only in the Poll, quiz questions only in the Quiz. In a quiz question, put a `*` before the right answer:

```
Poll:  Coffee or tea? | Coffee | Tea
Quiz:  Capital of Australia? | Sydney | *Canberra | Melbourne | Perth
```

With an empty list, Crowd asks a quick A / B / C / D question, so you can vote on anything by voice.

**Accents are kept.** Names, questions, answers, messages and the event name show as they were typed (*Léa*, *Molière*, *Félicitations !*): the BUSY Bar's fonts have no accented letters, so Crowd draws people's text with its own pixel font (é, è, ê, ë, à, ç, ñ, ü, ø, ł, š, ș, «», €...). An answer too long for its line slides by. Only the small scrolling line on the front drops the accents (*+ Lea*): it is too low for them.

**A vote closes as soon as every player has answered**, poll or quiz: no waiting for the timer when the whole room is done. The timer (or OK) closes it otherwise.

## Run it from your phone (organiser mode)

Hold **START** in the menu: the back shows a second QR code and a 6-digit **PIN**. Scan it with your own phone (or open the guest page and tap *I'm the host*, then type the PIN). Your phone becomes a remote control:

- switch modes (Menu, Poll, Quiz, Wall) and pick the question;
- open, close and go to the next question, show or hide the QR code on the bar, pause or resume the auto quiz;
- see live counts, the number of phones and the quiz leaderboard;
- approve or skip wall messages from a list, and see what is on the wall;
- see how many ntfy.sh messages are left today.

| Bar: organiser QR code and PIN | Bar: your phone is connected, with the messages left today |
| --- | --- |
| ![Front: PIN 091803, scan the back](docs/img/front-host.png) | ![Front: PIN 053173, host connected, in green](docs/img/front-host-connected.png) |
| ![Back: HOST, organiser QR code, PIN 091803](docs/img/back-host.png) | ![Back: HOST, QR code, PIN 053173, Host connected, 240 left today](docs/img/back-host-connected.png) |

| Live quiz | Scores | Wall approval |
| --- | --- | --- |
| <img src="docs/img/phone-host-quiz.png" alt="Organiser phone: quiz open, 5 seconds left, live answer counts, pause the auto quiz" width="230"> | <img src="docs/img/phone-host-leaderboard.png" alt="Organiser phone: right answer Canberra 67%, next question in 5 s, leaderboard" width="230"> | <img src="docs/img/phone-host-wall.png" alt="Organiser phone: two messages waiting with approve and skip buttons" width="230"> |

The bar's buttons keep working at the same time. The organiser page sends its commands on `<room>h<PIN>` and reads three topics on one connection: the guests' messages (it counts the votes itself), the bar's state for the guests (mode, question, phase) and snapshots on `<room>v<PIN>` (questions, right answers, scores, the wall queue), which the bar sends only when that part changes. Guests never see `h` or `v`; a new room makes a new PIN.

**Everyone plays under a name.** The page asks for a first name or nickname before anything else, and keeps it on the phone (*change* to pick another). The bar greets each newcomer (*+ Lea*), the organiser's page lists every player, and the guests' waiting screen shows who is already here. After each quiz question every phone shows the leaderboard, with its own line highlighted even when it is not in the top 5.

**Guests see only what you choose.** The bar also publishes what it shows on `<room>s`. The guest page listens to it: in the menu guests see *Hang on!*; during a vote they see the question and the real answers on the buttons, which unlock only while the vote is open, with the quiz countdown and then the results; on the wall only the message box is active. Everything else is greyed out.

| Your name first | Waiting, with who is here | Quiz open | Leaderboard on every phone |
| --- | --- | --- | --- |
| <img src="docs/img/phone-guest-name.png" alt="Guest phone: What's your name? A name box and Let's go" width="180"> | <img src="docs/img/phone-guest-wait.png" alt="Guest phone: Hang on! Already here: Zoe, Chloe, Max, Tom, Lea" width="180"> | <img src="docs/img/phone-guest-quiz.png" alt="Guest phone: Best pizza? 10 seconds, four coloured answer buttons" width="180"> | <img src="docs/img/phone-guest-bravo.png" alt="Guest phone: leaderboard, the player's own line highlighted, next question in 5 s" width="180"> |

If the page gets no word from the bar (for example when the day's ntfy.sh allowance is used up), it falls back to the free mode where all buttons work.

## Controls

- **Wheel**: choose the mode; choose the question before opening it; show or hide the QR code during a vote; browse the wall.
- **START**: enter a mode, open the vote, next question, skip a message.
- **OK**: close the vote, show a message. Hold OK in the menu to make a new room.
- **Hold START** in the menu: organiser QR code and PIN.
- **BACK**: back to the menu, quit.

## Settings

| Setting | What it does |
| --- | --- |
| Language | English, French, Spanish, German or Italian, for the bar and the phone page. |
| Event name | Shown on the back of the lobby, e.g. *Léa & Tom*. |
| Wall approval | On by default: each message waits for OK. Off: messages show at once. |
| Quiz time | 10, 20 or 30 seconds per question. |
| Quiz plays by itself | On by default: answer, scores and next question follow on their own. Off: you move on with START. |
| Poll timer | Never (close by hand), 30 s, 1 or 2 minutes. |
| Poll questions 1 to 8 | `Question \| answer \| answer`, shown in the Poll only. |
| Quiz questions 1 to 8 | `Question \| answer \| *right answer`, shown in the Quiz only. |
| Phone page | The web page the QR code opens. Leave the default. |
| ntfy server | `https://ntfy.sh` by default. Your own [ntfy server](https://docs.ntfy.sh/install/) has no daily limit; the QR code then carries its address after `@`. |

## How the phones talk to the bar

```
guest phone      --POST-->  ntfy.sh/<room>         <--poll--  BUSY Bar
guest phone      <--SSE---  ntfy.sh/<room>s        <--GET---  BUSY Bar  (what the bar shows, on change)
organiser phone  --POST-->  ntfy.sh/<room>h<PIN>  <--poll--  BUSY Bar  (commands)
organiser phone  <--SSE---  ntfy.sh/<room>v<PIN>  <--GET---  BUSY Bar  (snapshots, when they change)
organiser phone  <--SSE---  ntfy.sh/<room>, <room>s                  (votes counted on the phone)
```

- The **phone page** is a single static file, [`docs/index.html`](docs/index.html), served by GitHub Pages. The QR code opens it with the room name after `#`, so GitHub never sees the room name.
- Each tap is a small JSON message (`vote`, `msg`, `join`) posted to [ntfy.sh](https://ntfy.sh), a free, open-source message relay with no account. A phone says `join` with its name once per bar start (the bar's state carries its start time), and again only if the name changes: so the count is right after a restart, and a reload costs nothing.
- Each page keeps a single connection open for everything it listens to: ntfy.sh allows 30 open connections per internet address.
- The bar polls the room every 2.5 to 15 seconds depending on the mode (faster while the organiser is using its page), keeps the first vote of each phone, and backs off on its own if ntfy.sh asks it to slow down.

### ntfy.sh's free limits

ntfy.sh is free, and fair: it counts **per internet address**. Each address may make 60 requests at once, then 1 every 5 seconds, and send **250 messages a day**. Reading is free; only sending counts. Phones on mobile data each have their own address. The bar, the organiser's phone and every phone on the same Wi-Fi share one.

So Crowd sends as little as it can:

- the bar sends a message only when what it shows changes, never for a vote coming in: a 3-question quiz with 25 phones, run from the organiser's phone, costs the bar about 15 messages; an idle hour with the organiser's page open costs about a dozen (its hello every 10 minutes, and the bar's answer);
- the organiser's page counts the votes itself and says hello to the bar every 10 minutes (and when it comes back to the screen);
- each vote or wall message is one message, from the guest's own address, and each phone says its name once.

ntfy.sh also allows **30 open connections per address**: up to about 30 phones on one Wi-Fi (more on mobile data, or with your own ntfy server).

When the allowance runs out, everyone is told plainly: the bar's back shows *Daily limit hit*, the organiser's page says the bar cannot send updates until tomorrow, and a guest whose vote is refused reads that this Wi-Fi has used up today's free messages and can switch to mobile data. The host screen and the organiser's page show how many messages are left today. For big events, set your own ntfy server in the settings: no limit.

The bar alone makes about 450 to 750 requests an hour. Its own request budget keeps it within ntfy.sh's rate, and it slows down by itself when that budget runs low. After a long cut (no Wi-Fi for more than 2 minutes), it reads only the last minute of the room, so a backlog never fills its memory.

### Privacy

- The room is a random name of 12 letters and digits. Only people who scan the QR code know it. Hold OK in the menu to make a new one.
- Messages on ntfy.sh are public to anyone who knows the room name and are deleted after 12 hours. Don't send anything private.
- Guests play under the first name or nickname they choose: no real name is needed. No account, no cookie, no tracking: the page only keeps that name and a random id in the phone's storage, so that a reload does not count a second vote or a second player.

## Needs

- A BUSY Bar connected to Wi-Fi with internet access.
- Phones with a camera and internet access (mobile data or the venue's Wi-Fi).

## Build

This app was made with the BUSY Bar Emulator and its official TypeScript template. Source in [`src/`](src), settings in [`src/appmeta/settings.json`](src/appmeta/settings.json).
