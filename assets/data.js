/* SentinelAI web interface — data
   Every number on this site comes from the SentinelAI thesis (FYDP, Daffodil International University, 2026)
   and its experiment log. The demo run below is the end-to-end demo of Chapter 11 (log row 141):
   first 60 s of UBI-Fights test video F_176_1_0_0_0 (never used in training), 3 MViT-v2-S seeds,
   YELLOW 0.50 / RED 0.90, crowd limit 10, no restricted zone.
   To show another run, load its events CSV on the Dashboard page (same columns as demo_video.py writes). */

window.SENTINEL = {
  demo: {
    id: "F_176_1_0_0_0",
    title: "UBI-Fights test video F_176 · first 60 s",
    source: "UBI-Fights dataset (research use only); video not shown publicly",
    camera: "Outdoor driveway camera · 640×360 · 30 fps",
    seconds: 60,
    windowSeconds: 5,
    computeSeconds: 41,
    models: "MViT-v2-S × 3 seeds · weapon YOLO11s · fire/smoke YOLO11s · person count",
    thresholds: { yellow: 0.5, red: 0.9 },
    crowdLimit: 10,
    // per 5 s window: violence probability p (mean of 3 seeds), weapon score w, people in view.
    // Exact values from data/demo/F_176_1_0_0_0_events.csv (demo_video.py output, 25 Nov 2026); people = median of 16 frames.
    windows: [
      { t: 0, p: 0.3423, w: 0.016, people: 0 },
      { t: 5, p: 0.0263, w: 0.0239, people: 2 },
      { t: 10, p: 0.1759, w: 0.0, people: 2 },
      { t: 15, p: 0.3076, w: 0.4216, people: 2, note: "Weapon detector 0.42: probably a dark bag held by a man near the gate (not confirmed)" },
      { t: 20, p: 0.2524, w: 0.1384, people: 2.5 },
      { t: 25, p: 0.2095, w: 0.2586, people: 3, note: "Weapon detector 0.26: a dark bag marked as a rifle (false detection)" },
      { t: 30, p: 0.3667, w: 0.058, people: 3 },
      { t: 35, p: 0.3974, w: 0.0473, people: 3.5 },
      { t: 40, p: 0.6312, w: 0.0698, people: 3, note: "People pushing each other (checked on the video)" },
      { t: 45, p: 0.0823, w: 0.4951, people: 3, note: "Weapon detector 0.495, just below the YELLOW line: a dark bag carried by a man, labelled as a rifle (false detection)" },
      { t: 50, p: 0.6704, w: 0.1716, people: 3, note: "People pushing each other (checked on the video)" },
      { t: 55, p: 0.4556, w: 0.0336, people: 2 }
    ]
  },

  // research results (thesis chapters 4, 5, 7, 8, 11)
  progression: [
    { name: "MobileNetV3 + LSTM", note: "RLVS only (lab clips)", ubi: 0.619 },
    { name: "Mixed training", note: "+ UBI-Fights CCTV", ubi: 0.846 },
    { name: "R(2+1)D-18", note: "3D CNN", ubi: 0.890 },
    { name: "bal2", note: "2 CCTV sources, balanced", ubi: 0.896 },
    { name: "bal3", note: "+ Bus Violence, CCTV augmentation", ubi: 0.896 },
    { name: "MViT-v2-S", note: "video transformer (final)", ubi: 0.935 }
  ],
  unseen: [
    { name: "bal2", auc: 0.797 },
    { name: "bal3", auc: 0.871 },
    { name: "MViT-v2-S", auc: 0.903 }
  ],
  privacy: [
    { mode: "Faces blurred", delta: -0.001 },
    { mode: "Heads blurred", delta: -0.013 },
    { mode: "Low resolution (28 px)", delta: -0.046 },
    { mode: "Bodies blurred", delta: -0.081 },
    { mode: "Background only", delta: -0.137 }
  ]
};
