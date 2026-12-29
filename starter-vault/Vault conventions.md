---
type: system
tags: [system]
---
# Vault conventions

How notes and links are written, so the graph stays clean and every agent can follow it. Back to [[Home]].

## One note per thing
| Type | Folder | Name the note | Template |
| --- | --- | --- | --- |
| person | 40-People | Their full name: `Jane Smith` | Person |
| organisation | 50-Organisations | Its usual name: `Acme Ltd` | Organisation |
| project | 30-Projects | The project's name | Project |
| idea | 60-Ideas | A short phrase: `Booking app for clinics` | Idea |
| place | 70-Places | The place: `London`, `Manchester` | Place |
| meeting | 80-Meetings | `YYYY-MM-DD Who - what`: `2026-12-15 Jane Smith - pilot call` | Meeting |
| topic | 85-Topics | The subject: `Accessible housing` | Topic |
| area | 20-Areas | The area: `Health`, `Career` | Area |
| daily | 10-Daily | The date: `2026-12-18` | Daily |

Working notes have their own types: `capture` for thoughts in 00-Inbox, and `update`, `handoff` or `record` inside `agents/`.

Before creating a note, search for the thing, including its other names. Put other names and spellings in `aliases`, so one person never becomes two dots on the graph.

The brain app relies on these folder names, so don't rename or translate them.

## How a link is written
Each relationship is written twice, and both show as lines on the graph:
1. **In the note's properties**, as links in quotes:
   ```
   organisations:
     - "[[Acme Ltd]]"
   ```
2. **In the Relations list**, with what kind of link it is:
   ```
   - works_at [[Acme Ltd]]
   ```
The Relations list is what lets agents read what a link means.

## Relation words
| From | Relation | To |
| --- | --- | --- |
| person | works_at, founded, advises, invested_in, studied_at | organisation |
| person | knows, introduced_by, reports_to, works_with | person |
| person | partner_of, parent_of, child_of, sibling_of | person |
| person | from, based_in | place |
| organisation | based_in, operates_between | place |
| organisation | key_person | person |
| organisation | partner, customer, prospect | organisation |
| project | belongs_to | organisation, area |
| project | owner, collaborator | person |
| project | uses | topic, organisation |
| idea | about | topic |
| idea | inspired_by | anything |
| idea | became | project |
| meeting | attendee | person |
| meeting | about | project, organisation, idea |
| meeting | held_at | place |
| place, topic | part_of | place, topic |
| anything | related_to | anything (only when nothing else fits) |

## Every note's properties
- `type`: one of the types above
- `aliases`: other names
- `tags`: the type, plus a few topic tags
- `status`: where relevant (see each template). A project the owner is working on is `active`, which puts it on the brain app's first page. Working notes are `to file`, then `filed` or `handled`
- `source`: who wrote it: `you`, an agent's name, or `import`. `you` means the owner, including anything added in the brain app

## Facts and dates
- Put facts as short lines under **Observations**, with a category in brackets: `- [role] Head of housing`.
- Put dated events under **Log**, newest first: `- 2026-12-15: Pilot call, agreed next steps [[2026-12-15 Jane Smith - pilot call]]`.
- If something is a guess or out of date, say so: `(unconfirmed)`, `(as of Dec 2026)`.

## Links in daily notes and meetings
The first time a known person, organisation, project or place is mentioned in any note, link it. Daily notes link the meetings and people of that day, so the graph shows when things happened together.
