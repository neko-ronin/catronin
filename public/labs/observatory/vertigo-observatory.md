# Signal in the crowd: the Vertigo social observatory

[Illustrated field note and print layout](https://catronin.com/labs/observatory/)

Vertigo is a city simulation. One of its neighbourhoods, the Fold, has 24 residents on three floors. The social observatory is a control board for that neighbourhood. It shows what people do and why, and tests whether a change to a person or a rule makes a difference larger than luck. It is a first draft, and the society is invented.

## How it works

- **One set of rules.** The observatory imports the game's own modules. The Fold's social numbers live in one file that both read.
- **One-way window.** The game broadcasts its state once a second and has no listener. A check runs one day with and without the recorder and requires the two cities to serialize identically.
- **People.** Each resident has three fixed traits (openness, commitment, daring) and four changing needs (mood, stress, energy, hunger). A day lasts four minutes.
- **Bonds.** Trust is stored separately in each direction, along with meetings, favours owed and grievances.
- **Facts and beliefs.** Every traded parcel is full. What the buyer, seller and any witness saw, believed and said is recorded separately. Every complaint is therefore a mistake or a lie.

Two residents talk when one wants to ask (0.59 or more) and the other wants to answer (0.44 or more):

```text
wish = 0.58 * openness + 0.39 * mood + 0.37 * trust - 0.38 * stress
       - 0.23 if a stranger from another floor (0.39 for the two elders)
       + 0.12 if a favour is owed
```

## Telling an effect from luck

1. Copy the starting society. Never experiment on the original.
2. Run several mornings without the change and the same number with it. Give each morning its own frame rate and move starting hunger, energy and mood by up to 1.5 percentage points.
3. Record the same measures at the end of each run.
4. Call a difference real when the two sets do not overlap, or when the means differ by more than three standard errors. Require at least four mornings on each side.
5. Run the test on unchanged mornings to learn how often it raises a false alarm.

## Results

Three days, 12 mornings on each side. Bold marks differences the Lab called real.

| Change | Talks | Pairs who met | Bonds between floors | Average trust | Complaints |
| --- | ---: | ---: | ---: | ---: | ---: |
| None | 126 | 88 | 45.0% | 57.3% | 11.9 |
| Everyone's openness at 90% | **176** | **112** | **49.3%** | **59.6%** | **0** |
| No caution toward strangers | **137** | **98** | **54.3%** | **56.0%** | 11.8 |
| Every shift starts 30 s sooner | **120** | 86 | **47.7%** | 57.1% | **9.4** |
| Apologies restore nothing, bad parcels cost double | 126 | 87 | 45.3% | **56.3%** | 12.0 |
| Lantern floor's openness at 5% | **82** | **81** | **51.9%** | **52.9%** | **32.8** |
| Oda's openness at 0% | 125 | 89 | 44.7% | 57.1% | 12.0 |

False alarms: 40 unchanged mornings, split at random 20,000 times.

| Mornings on each side | At least one of ten measures called real |
| ---: | ---: |
| 4 | 14.3% |
| 5 (the default) | 10.2% |
| 8 | 5.5% |
| 12 | 4.5% |

## Limits

- The rules and numbers were chosen by hand. Nothing here has been validated against real human behaviour.
- The Lab does not yet correct for checking ten measures at once.
- "Real" says nothing about size. Some flagged differences are tiny.
- Some effects are partly built in. Buyers below 17% openness always expect a short parcel.
- Oda's openness started below 5%, so the last experiment barely changed anything.
- The fall in complaints when everyone runs late is unexplained. A separate check over five mornings did not find a consistent drop in trades.
- The Lab experiments on the Fold only. The observatory's history starts when its page opens.
