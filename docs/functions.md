# Built-in functions

Expressions can only call the functions below — nothing else is callable.

## Global

`idle`, `busy`, `round`, `floor`, `ceil`, `abs`, `sqrt`, `pow`, `min`, `max`, `clamp`, `sum`, `avg`, `len`, `range`, `upper`, `lower`, `join`, `sort`, `reverse`, `number`, `string`, `gradient`, `linear`, `radial`

## `format.*`

`format.currency`, `format.number`, `format.percent`, `format.compact`, `format.date`

## `math.*`

`math.round`, `math.floor`, `math.ceil`, `math.abs`, `math.sqrt`, `math.pow`, `math.min`, `math.max`, `math.clamp`, `math.sin`, `math.cos`, `math.log`

## `str.*`

`str.upper`, `str.lower`, `str.len`, `str.trim`, `str.includes`, `str.replace`, `str.split`, `str.startsWith`, `str.endsWith`, `str.replaceFirst`, `str.slice`

## `list.*`

`list.len`, `list.sum`, `list.avg`, `list.min`, `list.max`, `list.range`, `list.sort`, `list.reverse`, `list.join`, `list.includes`, `list.at`, `list.first`, `list.last`, `list.slice`, `list.push`, `list.remove`, `list.where`, `list.filter`, `list.find`, `list.some`, `list.every`, `list.count`, `list.indexOf`, `list.sortBy`, `list.search`, `list.unique`, `list.values`, `list.groupBy`, `list.countBy`, `list.sumBy`, `list.avgBy`, `list.minBy`, `list.maxBy`, `list.pairs`, `list.keys`, `list.update`, `list.removeBy`, `list.toggle`, `list.pluck`

## Familiar method calls (allowlist)

The calls below are accepted and lowered onto the registered operations (same limits, same budget). No other method exists; an unknown method, a wrong receiver or a wrong argument count is a static diagnostic with a suggestion.

| call | runs | notes |
|---|---|---|
| `text.includes(a1)` | `str.includes` |  |
| `text.startsWith(a1)` | `str.startsWith` |  |
| `text.endsWith(a1)` | `str.endsWith` |  |
| `text.trim()` | `str.trim` |  |
| `text.toLowerCase()` | `str.lower` |  |
| `text.toUpperCase()` | `str.upper` |  |
| `text.slice(a1, a2)` | `str.slice` |  |
| `text.split(a1)` | `str.split` | a separator is required (JavaScript would return the whole string) |
| `text.replace(a1, a2)` | `str.replaceFirst` | first occurrence only, like JavaScript; no regular expressions |
| `text.replaceAll(a1, a2)` | `str.replace` |  |
| `list.includes(a1)` | `list.includes` |  |
| `list.at(a1)` | `list.at` |  |
| `list.slice(a1, a2)` | `list.slice` |  |
| `list.join(a1)` | `list.join` | default separator is "," as in JavaScript default: [","] |

`{{ expr }}` interpolates only in Markdown lines. Inside a string argument it is not interpolated (the validator warns `interpolation-in-string`): write `"Items: " + n`.
