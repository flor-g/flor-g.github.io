# coursework_sync: all my coursework in one place

My courses post work in four places: Canvas, each course's website, the Ed Discussion forum and email. News about one homework can be spread across all four. I do not like to keep track of multiple interfaces on a daily basis, so I made coursework_sync. coursework_sync checks updates on the sources every few hours and puts everything in one Notion workspace, with every due date on one Google Calendar. Claude, an AI model, reads the course emails for me and, when I ask, turns lecture slides into uniformly formatted lecture notes.

Code: [github.com/flor-g/coursework_sync](https://github.com/flor-g/coursework_sync)

The screenshots are from my own workspace for Fall 2026. Names of instructors and course staff are blurred.

## A page for each course

At the top of each course page is what needs attention now. Below it are the to-do list, lecture slides, emails and files.

![A course page. The Important box lists what needs attention now, such as an upcoming exam.](coursework-sync/course-page.png)

![Further down: what is due in the next 14 days, and the slides for every lecture.](coursework-sync/todo-and-lectures.png)

## A page for each assignment

Everything about an assignment ends up on its page, whichever platform it came from: the instructions and files, the emails about it, and the answers staff gave on Ed.

![Staff answers from Ed on the page for Homework 6, newest first. Students' names are never copied.](coursework-sync/ed-clarifications.png)

## Email summaries

Claude Haiku gives each course email a short title, a category (such as *Deadline change* or *Exam*) and a summary, and links it to the assignments it mentions. If an email gives a different deadline from the one on record, Claude flags it in red rather than changing the date.

![An email filed by Claude: its title, the category "Deadline change", and a link to Lab 5.](coursework-sync/email-update.png)

![Claude's summary above the original email. The red line flags a deadline that doesn't match the one on record.](coursework-sync/email-summary.png)

## Lecture notes from slides

When I ask, Claude Opus rewrites a lecture's slides as notes that read like a textbook, with the original slides still linked on the page.

![The start of notes rewritten from a Data Structures lecture on sorting.](coursework-sync/lecture-notes.png)

![A worked example from the same notes.](coursework-sync/lecture-notes-example.png)
