**Turn any room into a live audience: everyone votes, answers and writes from their own phone, and the BUSY Bar shows the results.** No app to install and no account: guests scan the QR code on the back, a web page opens, and their taps reach the bar in a few seconds.

## Three modes

- **Poll**: ask a question with 2 to 4 answers. The back shows live bars and percentages, the front shows one coloured column per answer, growing with each vote. Close the vote, or let it close by itself (as soon as everyone has answered, or after a timer), and the winner lights up.
- **Quiz**: the same, against the clock (10, 20 or 30 seconds), with a right answer. Fast right answers score up to 1000 points. It plays by itself like a game show: 3-2-1, the question, the answer, the scores, the next question, up to the final scores. Press START once.
- **Wall**: guests send short messages (up to 60 characters). The host approves or skips each one with a single button, then the back shows them in turn next to the QR code. Approval can be turned off.

## How it works

1. Open Crowd: the back shows a QR code and how many phones have joined.
2. Guests scan it and type their name. The page has four big answer buttons and a message box, in the bar's language; the bar greets each newcomer, and every phone shows who is here and, after each quiz question, the leaderboard.
3. Turn the wheel to choose a mode and press START.

Names, questions, answers and messages keep their accents (Léa, Molière, Félicitations !): Crowd draws them with its own pixel font.

Each bar makes its own secret room (a random 12-character name). Phones send their taps to it through ntfy.sh, a free open-source message relay; the bar reads them. Nothing else is stored, there is no account, and you can make a new room at any time.

## Organiser mode

Hold START in the menu: the back shows a second QR code and a 6-digit PIN. Scan it with your phone to run Crowd from there: switch modes, pick and open questions, see live counts and the leaderboard, approve wall messages. Guests then see only what you choose: the question and its answers while the vote is open, the message box on the wall. The rest is greyed out.

## Controls

- **Wheel**: choose the mode; choose the question; show or hide the QR code during a vote; browse the wall.
- **START**: enter a mode, open the vote, go to the next question, skip a message.
- **OK**: close the vote, approve a message. Hold OK in the menu to make a new room.
- **Hold START** in the menu: organiser QR code and PIN.
- **BACK**: back to the menu, quit.

## Settings

- **Poll questions** and **quiz questions**: two lists of up to 8, written as "Question | answer | *right answer" (the star marks the quiz's right answer). Each shows only in its own mode.
- **Event name** shown on the back, **language** (English, French, Spanish, German, Italian), **quiz time**, **auto quiz** on or off, **poll timer** and **wall approval**.
- **ntfy server** (advanced): your own ntfy server instead of ntfy.sh, for no daily limit.

Good to know: ntfy.sh is free and takes 250 messages a day from one internet address, and every device on one Wi-Fi shares an address. Crowd sends as little as it can (a 3-question quiz run from the organiser's phone costs the bar about 15 messages, and each vote is one message), and the organiser's screen shows what is left today. In a big room, guests on mobile data each have their own allowance; the phone page says plainly when the Wi-Fi's allowance is used up.

Great for birthdays, weddings, team meetings, classrooms and talks. Needs Wi-Fi.
