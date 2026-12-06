# Built-in functions

Expressions can only call the functions below — nothing else is callable.

## Global

`idle`, `busy`, `round`, `floor`, `ceil`, `abs`, `sqrt`, `pow`, `min`, `max`, `clamp`, `sum`, `avg`, `len`, `range`, `upper`, `lower`, `join`, `sort`, `reverse`, `number`, `string`, `gradient`, `radial`

## `format.*`

`format.currency`, `format.number`, `format.percent`, `format.compact`, `format.date`

## `math.*`

`math.round`, `math.floor`, `math.ceil`, `math.abs`, `math.sqrt`, `math.pow`, `math.min`, `math.max`, `math.clamp`, `math.sin`, `math.cos`, `math.log`

## `str.*`

`str.upper`, `str.lower`, `str.len`, `str.trim`, `str.includes`, `str.startsWith`, `str.endsWith`, `str.replace` (all occurrences), `str.replaceFirst`, `str.split`, `str.slice`

## Familiar method calls (allowlist)

Fourteen familiar calls are accepted and lowered onto the registered operations above (same limits, same budget; no other method exists):

| receiver | methods |
|---|---|
| string | `includes` `startsWith` `endsWith` `trim` `toLowerCase` `toUpperCase` `slice` `split` `replace` `replaceAll` |
| list | `includes` `at` `slice` `join` |

`s.replace(a, b)` replaces the first occurrence only (as in JavaScript); `s.replaceAll(a, b)` replaces all. `list.join()` defaults to `","`. An unknown method (`s.charAt(0)`), a method on the wrong receiver (`n.trim()`) or a wrong argument count is a static diagnostic (`unknown-method`, `invalid-receiver`, `argument-count`) with a suggestion.

Interpolation `{{ expr }}` works only in Markdown lines. Inside a string argument it is NOT interpolated; the validator warns (`interpolation-in-string`): write `"Items: " + n`.

## `list.*`

`list.len`, `list.sum`, `list.avg`, `list.min`, `list.max`, `list.range`, `list.sort`, `list.reverse`, `list.join`, `list.includes`, `list.first`, `list.last`, `list.slice`, `list.push`, `list.remove`, `list.where`, `list.filter`, `list.find`, `list.some`, `list.every`, `list.count`, `list.indexOf`, `list.sortBy`, `list.search`, `list.unique`, `list.values`, `list.groupBy`, `list.countBy`, `list.sumBy`, `list.avgBy`, `list.minBy`, `list.maxBy`, `list.pairs`, `list.keys`, `list.update`, `list.removeBy`, `list.toggle`, `list.pluck`
