- Data: pair lines `Jan: 18` in the body, or `data=[["Jan", 18]]`. Options: `title height aspect color colors=[..] stroke grid axes legend labels markers tooltip ymin ymax ticks curve gradient radius xlabel ylabel yscale="log"` (xlabel/ylabel/yscale: bar, line, area only). Not every kind draws every option — the Core lists which kinds draw each; an unsupported one is ignored (info `inapplicable-prop`, with the kinds that do draw it).
- Text table = `a | b` rows (first row = header). Rich tables use @thead @tbody @tr @th @td (blocks); no visual props on those — style the content inside cells.
```mdx2
@chart.bar(title="Signups", height=200, xlabel="Month", ylabel="Users") {
  Jan: 18
  Feb: 24
  Mar: 31
}
```
