# flor-g.github.io: this website

This website is where I keep and showcase my research, my thoughts, and my projects. The pages are drawn as a file tree in plain text characters, and it can be accessed from a terminal as well as from a browser.

Code: [github.com/flor-g/flor-g.github.io](https://github.com/flor-g/flor-g.github.io)

## A file tree

Each section branches off the page with `\\---`, and opens to list what is inside. Documents open in boxes drawn with `+---+`, and `../` leads back to the home page. The faint flower behind the page is a still frame of a reaction–diffusion pattern, which is a kind of pattern Alan Turing proposed to explain how spots and stripes form in nature.

![The home page as it opens, with Thoughts starting on the gachapon.](website/home.png)

## gachapon.exe

At the top of Thoughts is a gachapon machine. Each turn of the crank drops a capsule, which bursts into five words taken from the pieces in Thoughts. After a few turns, you pick words from the pile: once you have picked enough, the machine names the piece that holds the most of them, and links to it.

![Two capsules in: three words picked, and the match, with the picked words it contains.](website/gachapon.png)

## Reading it from a terminal

The whole site is also plain text. `curl https://flor-g.github.io/index.txt` prints every section, piece and link, and `index.json` holds the same entries for programs. Essays print as Markdown, and PDFs download.

![The site read with curl.](website/terminal-curl.png)

The gachapon runs in a terminal too: `curl -O https://flor-g.github.io/gachapon.mjs && node gachapon.mjs`.

![The terminal gachapon after a match. Its last line is the command that prints the matched piece.](website/terminal-gachapon.png)

## Accessibility

- Screen readers skip the drawing: the branches, boxes and the gachapon machine are hidden from them, and the words read as plain lists, headings and buttons.
- Everything works from the keyboard.
- Chinese text is marked as Chinese, so screen readers read it in a Chinese voice.
- If your system asks for less motion, the gachapon skips its animation.
- Without JavaScript, the lists still show, and the plain-text version is linked.
- In a terminal, `node gachapon.mjs --plain` plays line by line, with typed commands, for screen readers.
