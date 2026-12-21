const pad = (id, center, width, depth, height, transition, angle = 0) => ({
  id,
  center,
  width,
  depth,
  height,
  transition,
  angle,
});

// Pure-data grading pads for Gushan Island West & East landmarks (acyclic import for modern-plans.js).
export const gushanWestPads = [
  // Western & South-Western Gushan (慕才亭, 秋瑾墓, 俞曲园纪念馆, 鉴亭, 西泠印社, 楼外楼)
  pad('mucai-pad', [-19.55, -23.46], 10, 10, 1.35, 5, -0.5),
  pad('qiujin-pad', [-18.02, -21.15], 14, 14, 2.2, 5, 0),
  pad('yuyue-pad', [-17.15, -19.62], 20, 16, 2.4, 6, 0.18),
  pad('xiling-lower-pad', [-15.65, -19.32], 46, 28, 2.6, 7, 0),
  pad('louwailou-main-pad', [-13.55, -19.26], 46, 24, 2.1, 7, 0),
  pad('louwailou-east-pad', [-12.18, -19.22], 30, 22, 2.0, 7, 0),
  pad('jianting-pad', [-17.35, -20.55], 10, 9, 5.4, 5, -0.95),
  pad('yangxian-pad', [-15.52, -19.98], 10, 10, 6.2, 5, 0),
  pad('xiling-sizhao-pad', [-14.88, -20.55], 14, 13, 11.5, 6, 0.20),
  pad('tijin-pad', [-16.05, -20.84], 17, 12, 12.8, 6, 0.12),
  pad('huayan-pad', [-15.55, -21.32], 8, 8, 16.5, 5, 0),
  pad('louwailou-west-pad', [-14.32, -19.68], 18, 14, 3.8, 6, 0),
  pad('louwailou-rear-pad', [-13.45, -20.12], 26, 14, 5.2, 6, 0),
];

export const gushanEastPads = [
  // Central, Eastern & Northern Gushan (光华复旦牌坊, 西湖天下景, 浙博馆区, 西湖美术馆, 白居易纪念馆, 放鹤亭, 林社, 敬一书院, 四照亭)
  pad('zhongshan-arch-pad', [-11.02, -18.88], 18, 14, 1.95, 5, 0.15),
  // Keep the stair crest close to the surveyed landing and avoid a 9 m artificial rise.
  pad('tianxiajing-pad', [-11.02, -21.75], 12, 12, 5.4, 6, 0.15),
  pad('zhebo-west-pad', [-7.82, -19.98], 36, 22, 3.2, 7, 0.24),
  pad('zhebo-main-pad', [-7.22, -21.28], 36, 24, 5.2, 7, 0.24),
  pad('zhebo-east-pad', [-6.05, -20.68], 28, 20, 3.0, 7, 0.515),
  pad('xihu-art-pad', [-4.75, -22.65], 42, 26, 3.6, 8, 0.76),
  pad('baijuyi-pad', [-5.25, -24.75], 24, 18, 3.4, 6, 0.72),
  pad('fanghe-pad', [-6.25, -28.08], 20, 16, 1.45, 6, Math.PI),
  pad('linshe-pad', [-6.95, -27.45], 20, 16, 2.8, 6, Math.PI),
  pad('jingyi-pad', [-8.25, -25.95], 20, 15, 10.5, 6, 0.10),
  pad('gushan-sizhao-pad', [-9.25, -24.45], 12, 12, 20.5, 7, 0),
];

export const gushanGradingPads = [...gushanWestPads, ...gushanEastPads];

// Survey Z and fraction of the rise. Adjacent flights share a level landing.
export const palaceStairs = {
  x: -11.02, width: 6.2, foot: 2.15,
  gate: gushanEastPads.find(pad => pad.id === 'zhongshan-arch-pad').height,
  crest: gushanEastPads.find(pad => pad.id === 'tianxiajing-pad').height,
  profile: [
    [-19.44, 0], [-19.86, .24], [-20.00, .24], [-20.42, .52], [-20.56, .52],
    [-20.96, .80], [-21.10, .80], [-21.42, 1], [-21.66, 1],
  ],
};
