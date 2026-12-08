# 公开校对材料槽

请将题面所述公开录像（标出第一次消极停表选手与允许拍号的正例、全段不该停表的负例）
按 `../README.md`（course-data/README.md）的 schema 放入本目录：

- `labels.json`
- `recordings/<id>.json`

在材料放入前，`npm run course:audit` 会报告 `insufficient-materials`，
课程门槛不启用，系统沿用原赛制。
