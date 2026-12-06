- Data: pair lines `Jan: 18` in the body, or `data=[["Jan", 18]]`. Options: `title height aspect color colors=[..] stroke grid axes legend labels markers tooltip ymin ymax ticks curve gradient radius xlabel ylabel yscale="log"`.
- Text table = `a | b` rows (first row = header). Rich tables use @thead @tbody @tr @th @td (blocks); no visual props on those — style the content inside cells.
```mdx2
@chart.bar(title="Signups", height=200, xlabel="Month", ylabel="Users") {
  Jan: 18
  Feb: 24
  Mar: 31
}
```
