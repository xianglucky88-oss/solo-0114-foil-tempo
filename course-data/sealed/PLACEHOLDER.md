# 封存留验材料槽

请将封存的一组留验录像与其标签放入本目录（`labels.json` + `recordings/`）。
选型过程只读取 `course-data/public`；本目录仅在门槛选定后由
`tools/course-calibrate.js run` 一次性复核，不参与网格搜索或调参。

材料未就位时，决策为 `insufficient-materials`，沿用原赛制。
