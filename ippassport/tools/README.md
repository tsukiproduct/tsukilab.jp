# 立体モデルの作り方

設定画（正面と背面）から、手のひらARに使う立体モデル（GLB）を作ります。画像生成は使いません。

1. 設定画を `ipcharacters/<キャラ>/` に置く。正面と背面が同じ大きさ、背景は無地
2. `cut.py` の `C` に、正面と背面の範囲を書き足す
3. `fig_build.py` の `CFG` に、厚みなどを書き足す
4. `python3 fig_build.py` を実行する（numpy・scipy・opencv-python が必要）
5. ページの `window.IPC.ar` に `"glb":"fig.glb"` を足す。`glb` が無いキャラは2Dだけになる

作り込んだ3Dモデルができたら、同じ名前のGLBに差し替えます。身長1、足元が原点、正面が+Z向き。
元の素材をそのまま見せるときは、モデルの extras に `keepMaterial: true` を入れます。

`fig3d.src.js` を直したときは、three@0.170.0 と esbuild を入れて次を実行します。

    npx esbuild fig3d.src.js --bundle --minify --format=esm --target=es2020 --legal-comments=inline --outfile=../assets/fig3d.js
