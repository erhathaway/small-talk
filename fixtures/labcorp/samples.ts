// Labcorp test numbers are strings because leading zeroes are significant.
export const samples = [
  {
    id: "001453",
    name: "hemoglobin-a1c",
    sha256: "a2d50898e8ab617000a7b93216304b4daba18381ff0c6e8400e12fee4241a1c9",
  },
  {
    id: "005009",
    name: "cbc-with-differential",
    sha256: "61ef358349c90a79068ae03b12ba13f6a2b579506df5d6cd2c68aa2c36f3218c",
  },
  {
    id: "081950",
    name: "vitamin-d",
    sha256: "e45ea345dea697956384c21e025a517854c6fbdfc09643749068ab7c42ac0d22",
  },
  {
    id: "120766",
    name: "cardiac-crp",
    sha256: "fd0c5e81f7d9d76de54a5e4bbf35c49d18e0ebefdbf1ad4169f971f33c727bd8",
  },
  {
    id: "123638",
    name: "nmr-lipoprofile",
    sha256: "9b6def8c905887a2b9f7824232656b7362d6410255ae4eec7c0baaa5c26d9f71",
  },
  {
    id: "235010",
    name: "lipid-panel-with-ratio",
    sha256: "d3b7d8961a96492d8c3b6cebe2269a39d40c11713ed34b8d587c0be49e0d58f1",
  },
  {
    id: "303756",
    name: "lipid-panel",
    sha256: "1c60d5de63af2a2989443fa83048f2488cd87d57fb0adb14bae49dd2d91e92f7",
  },
  {
    id: "322000",
    name: "comprehensive-metabolic-panel",
    sha256: "23b4eddb9c85844bcca8a6d9669fe65752e6cd205231b996df77273b55ea2990",
  },
] as const;
