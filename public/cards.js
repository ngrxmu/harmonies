/* Harmonies card & expansion registry (Base + Nature's Spirits + Pulse + Crescendo Whispers & Sanctuaries) */
(function (root) {
  'use strict';
  var CARD_LIST = [
  {
    "id": "h01",
    "number": 1,
    "code": "#01",
    "spirit": false,
    "name": "鳄鱼",
    "csvName": "鳄鱼",
    "enName": "Crocodile",
    "points": [
      4,
      9,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h01.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h02",
    "number": 2,
    "code": "#02",
    "spirit": false,
    "name": "鳐鱼",
    "csvName": "鳐鱼",
    "enName": "Stingray",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h02.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h03",
    "number": 3,
    "code": "#03",
    "spirit": false,
    "name": "鳟鱼",
    "csvName": "鱼",
    "enName": "Trout",
    "points": [
      3,
      6,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h03.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h04",
    "number": 4,
    "code": "#04",
    "spirit": false,
    "name": "水獭",
    "csvName": "水獭",
    "enName": "Otter",
    "points": [
      5,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h04.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h05",
    "number": 5,
    "code": "#05",
    "spirit": false,
    "name": "青蛙",
    "csvName": "青蛙",
    "enName": "Frog",
    "points": [
      2,
      4,
      6,
      10,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h05.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h06",
    "number": 6,
    "code": "#06",
    "spirit": false,
    "name": "绿头鸭",
    "csvName": "鸭子",
    "enName": "Duck",
    "points": [
      2,
      4,
      8,
      13
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h06.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h07",
    "number": 7,
    "code": "#07",
    "spirit": false,
    "name": "火烈鸟",
    "csvName": "火烈鸟",
    "enName": "Flamingo",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/h07.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h08",
    "number": 8,
    "code": "#08",
    "spirit": false,
    "name": "壁虎",
    "csvName": "蜥蜴",
    "enName": "Gecko",
    "points": [
      5,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h08.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h09",
    "number": 9,
    "code": "#09",
    "spirit": false,
    "name": "田鼠",
    "csvName": "老鼠",
    "enName": "Mouse",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/h09.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h10",
    "number": 10,
    "code": "#10",
    "spirit": false,
    "name": "孔雀",
    "csvName": "孔雀",
    "enName": "Peacock",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/h10.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h11",
    "number": 11,
    "code": "#11",
    "spirit": false,
    "name": "松鼠",
    "csvName": "松鼠",
    "enName": "Squirrel",
    "points": [
      4,
      9,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h11.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h12",
    "number": 12,
    "code": "#12",
    "spirit": false,
    "name": "刺猬",
    "csvName": "刺猬",
    "enName": "Hedgehog",
    "points": [
      5,
      12
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/h12.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h13",
    "number": 13,
    "code": "#13",
    "spirit": false,
    "name": "蜜蜂",
    "csvName": "蜜蜂",
    "enName": "Bee",
    "points": [
      8,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h13.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h14",
    "number": 14,
    "code": "#14",
    "spirit": false,
    "name": "棕熊",
    "csvName": "棕熊",
    "enName": "Bear",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h14.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h15",
    "number": 15,
    "code": "#15",
    "spirit": false,
    "name": "野兔",
    "csvName": "兔子",
    "enName": "Rabbit",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      }
    ],
    "theme": "green",
    "svg": "cards/h15.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h16",
    "number": 16,
    "code": "#16",
    "spirit": false,
    "name": "鹦鹉",
    "csvName": "鹦鹉/林鸟",
    "enName": "Parrot",
    "points": [
      4,
      9,
      14
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h16.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h17",
    "number": 17,
    "code": "#17",
    "spirit": false,
    "name": "野猪",
    "csvName": "野猪",
    "enName": "Boar",
    "points": [
      4,
      8,
      13
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      }
    ],
    "theme": "green",
    "svg": "cards/h17.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h18",
    "number": 18,
    "code": "#18",
    "spirit": false,
    "name": "考拉",
    "csvName": "考拉",
    "enName": "Koala",
    "points": [
      3,
      6,
      10,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      }
    ],
    "theme": "green",
    "svg": "cards/h18.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h19",
    "number": 19,
    "code": "#19",
    "spirit": false,
    "name": "灰狼",
    "csvName": "狼",
    "enName": "Wolf",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h19.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h20",
    "number": 20,
    "code": "#20",
    "spirit": false,
    "name": "翠鸟",
    "csvName": "翠鸟",
    "enName": "Kingfisher",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h20.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h21",
    "number": 21,
    "code": "#21",
    "spirit": false,
    "name": "企鹅",
    "csvName": "企鹅",
    "enName": "Penguin",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/h21.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h22",
    "number": 22,
    "code": "#22",
    "spirit": false,
    "name": "蝙蝠",
    "csvName": "蝙蝠",
    "enName": "Bat",
    "points": [
      3,
      6,
      10,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h22.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h23",
    "number": 23,
    "code": "#23",
    "spirit": false,
    "name": "耳廓狐",
    "csvName": "耳廓狐",
    "enName": "Fennec",
    "points": [
      4,
      9,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h23.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h24",
    "number": 24,
    "code": "#24",
    "spirit": false,
    "name": "海雀",
    "csvName": "雪地小鸟",
    "enName": "Puffin",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/h24.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h25",
    "number": 25,
    "code": "#25",
    "spirit": false,
    "name": "秃鹫",
    "csvName": "秃鹫/鹰",
    "enName": "Vulture",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray",
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h25.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h26",
    "number": 26,
    "code": "#26",
    "spirit": false,
    "name": "狐獴",
    "csvName": "狐獴",
    "enName": "Meerkat",
    "points": [
      2,
      5,
      9,
      14
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h26.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h27",
    "number": 27,
    "code": "#27",
    "spirit": false,
    "name": "乌鸦",
    "csvName": "乌鸦",
    "enName": "Raven",
    "points": [
      4,
      9
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h27.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h28",
    "number": 28,
    "code": "#28",
    "spirit": false,
    "name": "羊驼",
    "csvName": "羊驼",
    "enName": "Alpaca",
    "points": [
      5,
      12
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h28.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h29",
    "number": 29,
    "code": "#29",
    "spirit": false,
    "name": "白狐",
    "csvName": "白狐",
    "enName": "Arctic Fox",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h29.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h30",
    "number": 30,
    "code": "#30",
    "spirit": false,
    "name": "浣熊",
    "csvName": "浣熊",
    "enName": "Raccoon",
    "points": [
      6,
      12
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h30.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h31",
    "number": 31,
    "code": "#31",
    "spirit": false,
    "name": "瓢虫",
    "csvName": "瓢虫",
    "enName": "Ladybug",
    "points": [
      2,
      5,
      8,
      12,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h31.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h32",
    "number": 32,
    "code": "#32",
    "spirit": false,
    "name": "黑豹",
    "csvName": "黑豹",
    "enName": "Panther",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h32.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  {
    "id": "h33",
    "number": 33,
    "code": "#33",
    "spirit": true,
    "name": "狮灵",
    "csvName": "狮子（自然之灵）",
    "enName": "Lion Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h33.svg",
    "spiritRuleZh": "每组田野：3 格及以上 10 分，1–2 格 2 分。",
    "spiritRuleEn": "Each yellow group: 10 points at size 3+, otherwise 2.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h34",
    "number": 34,
    "code": "#34",
    "spirit": true,
    "name": "蝶灵",
    "csvName": "蝴蝶（自然之灵）",
    "enName": "Butterfly Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h34.svg",
    "spiritRuleZh": "每组田野 5 分，单格也算。",
    "spiritRuleEn": "5 points per yellow group, including singletons.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h35",
    "number": 35,
    "code": "#35",
    "spirit": true,
    "name": "鹿灵",
    "csvName": "牡鹿（自然之灵）",
    "enName": "Stag Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h35.svg",
    "spiritRuleZh": "每棵高度 2 或 3 的树木加 4 分。",
    "spiritRuleEn": "4 points per tree of height 2 or 3.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h36",
    "number": 36,
    "code": "#36",
    "spirit": true,
    "name": "鸮灵",
    "csvName": "猫头鹰（自然之灵）",
    "enName": "Owl Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h36.svg",
    "spiritRuleZh": "每棵高度 1–2 的树木加 3 分，高度 3 加 1 分。",
    "spiritRuleEn": "Each tree: 3 points at height 1 or 2, otherwise 1.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h37",
    "number": 37,
    "code": "#37",
    "spirit": true,
    "name": "猫灵",
    "csvName": "猫（自然之灵）",
    "enName": "Cat Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h37.svg",
    "spiritRuleZh": "每组相连的两层建筑加 4 分，单栋也算。",
    "spiritRuleEn": "4 points per connected group of buildings, including singletons.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h38",
    "number": 38,
    "code": "#38",
    "spirit": true,
    "name": "鹳灵",
    "csvName": "鹳（自然之灵）",
    "enName": "Stork Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h38.svg",
    "spiritRuleZh": "每组至少两栋的相连建筑加 6 分（勘误后数值）。",
    "spiritRuleEn": "6 points per connected group of at least 2 buildings (corrected printing).",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h39",
    "number": 39,
    "code": "#39",
    "spirit": true,
    "name": "羊灵",
    "csvName": "盘羊（自然之灵）",
    "enName": "Ram Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray",
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h39.svg",
    "spiritRuleZh": "每座高度 2 或 3 的山加 4 分，孤山也算。",
    "spiritRuleEn": "4 points per mountain of height 2 or 3, including isolated mountains.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h40",
    "number": 40,
    "code": "#40",
    "spirit": true,
    "name": "旱獭灵",
    "csvName": "土拨鼠（自然之灵）",
    "enName": "Marmot Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/h40.svg",
    "spiritRuleZh": "每座高度 1–2 的山加 3 分，高度 3 加 1 分，孤山也算。",
    "spiritRuleEn": "Each mountain: 3 points at height 1 or 2, otherwise 1, including isolated mountains.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h41",
    "number": 41,
    "code": "#41",
    "spirit": true,
    "name": "蜻蜓灵",
    "csvName": "蜻蜓（自然之灵）",
    "enName": "Dragonfly Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/h41.svg",
    "spiritRuleZh": "每组至少 2 格的水域加 7 分。",
    "spiritRuleEn": "7 points per connected group of at least 2 water tokens.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "h42",
    "number": 42,
    "code": "#42",
    "spirit": true,
    "name": "龟灵",
    "csvName": "海龟（自然之灵）",
    "enName": "Turtle Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/h42.svg",
    "spiritRuleZh": "每枚水域加 2 分。",
    "spiritRuleEn": "2 points per water token.",
    "expansion": "spirits",
    "whisper": false
  },
  {
    "id": "p01",
    "number": 43,
    "code": "P01",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "大熊猫",
    "csvName": "大熊猫",
    "enName": "Panda",
    "points": [
      6,
      13,
      21
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/p01.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p02",
    "number": 44,
    "code": "P02",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "老虎",
    "csvName": "老虎",
    "enName": "Tiger",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/p02.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p03",
    "number": 45,
    "code": "P03",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "变色龙",
    "csvName": "变色龙",
    "enName": "Chameleon",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      },
      {
        "q": 1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/p03.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p04",
    "number": 46,
    "code": "P04",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "骆驼",
    "csvName": "骆驼",
    "enName": "Camel",
    "points": [
      4,
      9,
      15,
      22
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": 1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/p04.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p05",
    "number": 47,
    "code": "P05",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "海鸥",
    "csvName": "海鸥",
    "enName": "Seagull",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/p05.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p06",
    "number": 48,
    "code": "P06",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "食人鱼",
    "csvName": "食人鱼",
    "enName": "Piranha",
    "points": [
      6,
      13,
      21
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/p06.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p07",
    "number": 49,
    "code": "P07",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "美西螈",
    "csvName": "美西螈",
    "enName": "Axolotl",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/p07.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p08",
    "number": 50,
    "code": "P08",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "甲虫",
    "csvName": "甲虫",
    "enName": "Beetle",
    "points": [
      6,
      14
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": 1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": 1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/p08.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p09",
    "number": 51,
    "code": "P09",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "牦牛",
    "csvName": "牦牛",
    "enName": "Yak",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/p09.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "p10",
    "number": 52,
    "code": "P10",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "知更鸟",
    "csvName": "知更鸟",
    "enName": "Robin",
    "points": [
      5,
      12,
      20
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/p10.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  {
    "id": "w01",
    "number": 53,
    "code": "W01",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "蘑菇",
    "name": "荧光菇",
    "csvName": "荧光菇",
    "enName": "Glow Mushroom",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/w01.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w02",
    "number": 54,
    "code": "W02",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "蘑菇",
    "name": "红伞菇",
    "csvName": "红伞菇",
    "enName": "Redcap Mushroom",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/w02.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w03",
    "number": 55,
    "code": "W03",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "珊瑚",
    "name": "星珊瑚",
    "csvName": "星珊瑚",
    "enName": "Star Coral",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/w03.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w04",
    "number": 56,
    "code": "W04",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "珊瑚",
    "name": "扇珊瑚",
    "csvName": "扇珊瑚",
    "enName": "Sea Fan Coral",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/w04.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w05",
    "number": 57,
    "code": "W05",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "花卉",
    "name": "晨露花",
    "csvName": "晨露花",
    "enName": "Dewdrop Blossom",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/w05.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w06",
    "number": 58,
    "code": "W06",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "花卉",
    "name": "向阳菊",
    "csvName": "向阳菊",
    "enName": "Sunburst Daisy",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/w06.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w07",
    "number": 59,
    "code": "W07",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "矿石",
    "name": "紫水晶",
    "csvName": "紫水晶",
    "enName": "Amethyst Cluster",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/w07.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w08",
    "number": 60,
    "code": "W08",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "矿石",
    "name": "琥珀矿",
    "csvName": "琥珀矿",
    "enName": "Amber Ore",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/w08.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w09",
    "number": 61,
    "code": "W09",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "矿石",
    "name": "苔藓石",
    "csvName": "苔藓石",
    "enName": "Mossy Geode",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/w09.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  {
    "id": "w10",
    "number": 62,
    "code": "W10",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "花卉",
    "name": "琉璃铃",
    "csvName": "琉璃铃",
    "enName": "Glassbell Flower",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/w10.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  }
];
  var CARDS = {
  "h01": {
    "id": "h01",
    "number": 1,
    "code": "#01",
    "spirit": false,
    "name": "鳄鱼",
    "csvName": "鳄鱼",
    "enName": "Crocodile",
    "points": [
      4,
      9,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h01.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h02": {
    "id": "h02",
    "number": 2,
    "code": "#02",
    "spirit": false,
    "name": "鳐鱼",
    "csvName": "鳐鱼",
    "enName": "Stingray",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h02.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h03": {
    "id": "h03",
    "number": 3,
    "code": "#03",
    "spirit": false,
    "name": "鳟鱼",
    "csvName": "鱼",
    "enName": "Trout",
    "points": [
      3,
      6,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h03.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h04": {
    "id": "h04",
    "number": 4,
    "code": "#04",
    "spirit": false,
    "name": "水獭",
    "csvName": "水獭",
    "enName": "Otter",
    "points": [
      5,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h04.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h05": {
    "id": "h05",
    "number": 5,
    "code": "#05",
    "spirit": false,
    "name": "青蛙",
    "csvName": "青蛙",
    "enName": "Frog",
    "points": [
      2,
      4,
      6,
      10,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h05.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h06": {
    "id": "h06",
    "number": 6,
    "code": "#06",
    "spirit": false,
    "name": "绿头鸭",
    "csvName": "鸭子",
    "enName": "Duck",
    "points": [
      2,
      4,
      8,
      13
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      }
    ],
    "theme": "blue",
    "svg": "cards/h06.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h07": {
    "id": "h07",
    "number": 7,
    "code": "#07",
    "spirit": false,
    "name": "火烈鸟",
    "csvName": "火烈鸟",
    "enName": "Flamingo",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/h07.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h08": {
    "id": "h08",
    "number": 8,
    "code": "#08",
    "spirit": false,
    "name": "壁虎",
    "csvName": "蜥蜴",
    "enName": "Gecko",
    "points": [
      5,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h08.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h09": {
    "id": "h09",
    "number": 9,
    "code": "#09",
    "spirit": false,
    "name": "田鼠",
    "csvName": "老鼠",
    "enName": "Mouse",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/h09.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h10": {
    "id": "h10",
    "number": 10,
    "code": "#10",
    "spirit": false,
    "name": "孔雀",
    "csvName": "孔雀",
    "enName": "Peacock",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/h10.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h11": {
    "id": "h11",
    "number": 11,
    "code": "#11",
    "spirit": false,
    "name": "松鼠",
    "csvName": "松鼠",
    "enName": "Squirrel",
    "points": [
      4,
      9,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h11.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h12": {
    "id": "h12",
    "number": 12,
    "code": "#12",
    "spirit": false,
    "name": "刺猬",
    "csvName": "刺猬",
    "enName": "Hedgehog",
    "points": [
      5,
      12
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/h12.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h13": {
    "id": "h13",
    "number": 13,
    "code": "#13",
    "spirit": false,
    "name": "蜜蜂",
    "csvName": "蜜蜂",
    "enName": "Bee",
    "points": [
      8,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h13.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h14": {
    "id": "h14",
    "number": 14,
    "code": "#14",
    "spirit": false,
    "name": "棕熊",
    "csvName": "棕熊",
    "enName": "Bear",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h14.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h15": {
    "id": "h15",
    "number": 15,
    "code": "#15",
    "spirit": false,
    "name": "野兔",
    "csvName": "兔子",
    "enName": "Rabbit",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      }
    ],
    "theme": "green",
    "svg": "cards/h15.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h16": {
    "id": "h16",
    "number": 16,
    "code": "#16",
    "spirit": false,
    "name": "鹦鹉",
    "csvName": "鹦鹉/林鸟",
    "enName": "Parrot",
    "points": [
      4,
      9,
      14
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h16.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h17": {
    "id": "h17",
    "number": 17,
    "code": "#17",
    "spirit": false,
    "name": "野猪",
    "csvName": "野猪",
    "enName": "Boar",
    "points": [
      4,
      8,
      13
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      }
    ],
    "theme": "green",
    "svg": "cards/h17.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h18": {
    "id": "h18",
    "number": 18,
    "code": "#18",
    "spirit": false,
    "name": "考拉",
    "csvName": "考拉",
    "enName": "Koala",
    "points": [
      3,
      6,
      10,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      }
    ],
    "theme": "green",
    "svg": "cards/h18.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h19": {
    "id": "h19",
    "number": 19,
    "code": "#19",
    "spirit": false,
    "name": "灰狼",
    "csvName": "狼",
    "enName": "Wolf",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h19.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h20": {
    "id": "h20",
    "number": 20,
    "code": "#20",
    "spirit": false,
    "name": "翠鸟",
    "csvName": "翠鸟",
    "enName": "Kingfisher",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h20.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h21": {
    "id": "h21",
    "number": 21,
    "code": "#21",
    "spirit": false,
    "name": "企鹅",
    "csvName": "企鹅",
    "enName": "Penguin",
    "points": [
      4,
      10,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/h21.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h22": {
    "id": "h22",
    "number": 22,
    "code": "#22",
    "spirit": false,
    "name": "蝙蝠",
    "csvName": "蝙蝠",
    "enName": "Bat",
    "points": [
      3,
      6,
      10,
      15
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h22.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h23": {
    "id": "h23",
    "number": 23,
    "code": "#23",
    "spirit": false,
    "name": "耳廓狐",
    "csvName": "耳廓狐",
    "enName": "Fennec",
    "points": [
      4,
      9,
      16
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h23.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h24": {
    "id": "h24",
    "number": 24,
    "code": "#24",
    "spirit": false,
    "name": "海雀",
    "csvName": "雪地小鸟",
    "enName": "Puffin",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/h24.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h25": {
    "id": "h25",
    "number": 25,
    "code": "#25",
    "spirit": false,
    "name": "秃鹫",
    "csvName": "秃鹫/鹰",
    "enName": "Vulture",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray",
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h25.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h26": {
    "id": "h26",
    "number": 26,
    "code": "#26",
    "spirit": false,
    "name": "狐獴",
    "csvName": "狐獴",
    "enName": "Meerkat",
    "points": [
      2,
      5,
      9,
      14
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h26.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h27": {
    "id": "h27",
    "number": 27,
    "code": "#27",
    "spirit": false,
    "name": "乌鸦",
    "csvName": "乌鸦",
    "enName": "Raven",
    "points": [
      4,
      9
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h27.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h28": {
    "id": "h28",
    "number": 28,
    "code": "#28",
    "spirit": false,
    "name": "羊驼",
    "csvName": "羊驼",
    "enName": "Alpaca",
    "points": [
      5,
      12
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h28.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h29": {
    "id": "h29",
    "number": 29,
    "code": "#29",
    "spirit": false,
    "name": "白狐",
    "csvName": "白狐",
    "enName": "Arctic Fox",
    "points": [
      5,
      10,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h29.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h30": {
    "id": "h30",
    "number": 30,
    "code": "#30",
    "spirit": false,
    "name": "浣熊",
    "csvName": "浣熊",
    "enName": "Raccoon",
    "points": [
      6,
      12
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h30.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h31": {
    "id": "h31",
    "number": 31,
    "code": "#31",
    "spirit": false,
    "name": "瓢虫",
    "csvName": "瓢虫",
    "enName": "Ladybug",
    "points": [
      2,
      5,
      8,
      12,
      17
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h31.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h32": {
    "id": "h32",
    "number": 32,
    "code": "#32",
    "spirit": false,
    "name": "黑豹",
    "csvName": "黑豹",
    "enName": "Panther",
    "points": [
      5,
      11
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h32.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": "",
    "expansion": "base",
    "whisper": false
  },
  "h33": {
    "id": "h33",
    "number": 33,
    "code": "#33",
    "spirit": true,
    "name": "狮灵",
    "csvName": "狮子（自然之灵）",
    "enName": "Lion Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/h33.svg",
    "spiritRuleZh": "每组田野：3 格及以上 10 分，1–2 格 2 分。",
    "spiritRuleEn": "Each yellow group: 10 points at size 3+, otherwise 2.",
    "expansion": "spirits",
    "whisper": false
  },
  "h34": {
    "id": "h34",
    "number": 34,
    "code": "#34",
    "spirit": true,
    "name": "蝶灵",
    "csvName": "蝴蝶（自然之灵）",
    "enName": "Butterfly Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": true
      }
    ],
    "theme": "yellow",
    "svg": "cards/h34.svg",
    "spiritRuleZh": "每组田野 5 分，单格也算。",
    "spiritRuleEn": "5 points per yellow group, including singletons.",
    "expansion": "spirits",
    "whisper": false
  },
  "h35": {
    "id": "h35",
    "number": 35,
    "code": "#35",
    "spirit": true,
    "name": "鹿灵",
    "csvName": "牡鹿（自然之灵）",
    "enName": "Stag Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h35.svg",
    "spiritRuleZh": "每棵高度 2 或 3 的树木加 4 分。",
    "spiritRuleEn": "4 points per tree of height 2 or 3.",
    "expansion": "spirits",
    "whisper": false
  },
  "h36": {
    "id": "h36",
    "number": 36,
    "code": "#36",
    "spirit": true,
    "name": "鸮灵",
    "csvName": "猫头鹰（自然之灵）",
    "enName": "Owl Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/h36.svg",
    "spiritRuleZh": "每棵高度 1–2 的树木加 3 分，高度 3 加 1 分。",
    "spiritRuleEn": "Each tree: 3 points at height 1 or 2, otherwise 1.",
    "expansion": "spirits",
    "whisper": false
  },
  "h37": {
    "id": "h37",
    "number": 37,
    "code": "#37",
    "spirit": true,
    "name": "猫灵",
    "csvName": "猫（自然之灵）",
    "enName": "Cat Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h37.svg",
    "spiritRuleZh": "每组相连的两层建筑加 4 分，单栋也算。",
    "spiritRuleEn": "4 points per connected group of buildings, including singletons.",
    "expansion": "spirits",
    "whisper": false
  },
  "h38": {
    "id": "h38",
    "number": 38,
    "code": "#38",
    "spirit": true,
    "name": "鹳灵",
    "csvName": "鹳（自然之灵）",
    "enName": "Stork Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      }
    ],
    "theme": "red",
    "svg": "cards/h38.svg",
    "spiritRuleZh": "每组至少两栋的相连建筑加 6 分（勘误后数值）。",
    "spiritRuleEn": "6 points per connected group of at least 2 buildings (corrected printing).",
    "expansion": "spirits",
    "whisper": false
  },
  "h39": {
    "id": "h39",
    "number": 39,
    "code": "#39",
    "spirit": true,
    "name": "羊灵",
    "csvName": "盘羊（自然之灵）",
    "enName": "Ram Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray",
          "gray"
        ],
        "animal": true
      }
    ],
    "theme": "gray",
    "svg": "cards/h39.svg",
    "spiritRuleZh": "每座高度 2 或 3 的山加 4 分，孤山也算。",
    "spiritRuleEn": "4 points per mountain of height 2 or 3, including isolated mountains.",
    "expansion": "spirits",
    "whisper": false
  },
  "h40": {
    "id": "h40",
    "number": 40,
    "code": "#40",
    "spirit": true,
    "name": "旱獭灵",
    "csvName": "土拨鼠（自然之灵）",
    "enName": "Marmot Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": -1,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/h40.svg",
    "spiritRuleZh": "每座高度 1–2 的山加 3 分，高度 3 加 1 分，孤山也算。",
    "spiritRuleEn": "Each mountain: 3 points at height 1 or 2, otherwise 1, including isolated mountains.",
    "expansion": "spirits",
    "whisper": false
  },
  "h41": {
    "id": "h41",
    "number": 41,
    "code": "#41",
    "spirit": true,
    "name": "蜻蜓灵",
    "csvName": "蜻蜓（自然之灵）",
    "enName": "Dragonfly Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/h41.svg",
    "spiritRuleZh": "每组至少 2 格的水域加 7 分。",
    "spiritRuleEn": "7 points per connected group of at least 2 water tokens.",
    "expansion": "spirits",
    "whisper": false
  },
  "h42": {
    "id": "h42",
    "number": 42,
    "code": "#42",
    "spirit": true,
    "name": "龟灵",
    "csvName": "海龟（自然之灵）",
    "enName": "Turtle Spirit",
    "points": [
      0
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -2,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/h42.svg",
    "spiritRuleZh": "每枚水域加 2 分。",
    "spiritRuleEn": "2 points per water token.",
    "expansion": "spirits",
    "whisper": false
  },
  "p01": {
    "id": "p01",
    "number": 43,
    "code": "P01",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "大熊猫",
    "csvName": "大熊猫",
    "enName": "Panda",
    "points": [
      6,
      13,
      21
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/p01.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p02": {
    "id": "p02",
    "number": 44,
    "code": "P02",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "老虎",
    "csvName": "老虎",
    "enName": "Tiger",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/p02.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p03": {
    "id": "p03",
    "number": 45,
    "code": "P03",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "变色龙",
    "csvName": "变色龙",
    "enName": "Chameleon",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      },
      {
        "q": 1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/p03.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p04": {
    "id": "p04",
    "number": 46,
    "code": "P04",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "骆驼",
    "csvName": "骆驼",
    "enName": "Camel",
    "points": [
      4,
      9,
      15,
      22
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      },
      {
        "q": 1,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/p04.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p05": {
    "id": "p05",
    "number": 47,
    "code": "P05",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "海鸥",
    "csvName": "海鸥",
    "enName": "Seagull",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      },
      {
        "q": -1,
        "r": 1,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/p05.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p06": {
    "id": "p06",
    "number": 48,
    "code": "P06",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "食人鱼",
    "csvName": "食人鱼",
    "enName": "Piranha",
    "points": [
      6,
      13,
      21
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/p06.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p07": {
    "id": "p07",
    "number": 49,
    "code": "P07",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "美西螈",
    "csvName": "美西螈",
    "enName": "Axolotl",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/p07.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p08": {
    "id": "p08",
    "number": 50,
    "code": "P08",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "甲虫",
    "csvName": "甲虫",
    "enName": "Beetle",
    "points": [
      6,
      14
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": 1,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": false
      },
      {
        "q": 1,
        "r": -1,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/p08.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p09": {
    "id": "p09",
    "number": 51,
    "code": "P09",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "牦牛",
    "csvName": "牦牛",
    "enName": "Yak",
    "points": [
      5,
      11,
      18
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": 1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/p09.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "p10": {
    "id": "p10",
    "number": 52,
    "code": "P10",
    "spirit": false,
    "whisper": false,
    "expansion": "pulse",
    "name": "知更鸟",
    "csvName": "知更鸟",
    "enName": "Robin",
    "points": [
      5,
      12,
      20
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      },
      {
        "q": 0,
        "r": -1,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/p10.svg",
    "spiritRuleZh": "",
    "spiritRuleEn": ""
  },
  "w01": {
    "id": "w01",
    "number": 53,
    "code": "W01",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "蘑菇",
    "name": "荧光菇",
    "csvName": "荧光菇",
    "enName": "Glow Mushroom",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/w01.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w02": {
    "id": "w02",
    "number": 54,
    "code": "W02",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "蘑菇",
    "name": "红伞菇",
    "csvName": "红伞菇",
    "enName": "Redcap Mushroom",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "brown",
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "green",
    "svg": "cards/w02.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w03": {
    "id": "w03",
    "number": 55,
    "code": "W03",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "珊瑚",
    "name": "星珊瑚",
    "csvName": "星珊瑚",
    "enName": "Star Coral",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/w03.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w04": {
    "id": "w04",
    "number": 56,
    "code": "W04",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "珊瑚",
    "name": "扇珊瑚",
    "csvName": "扇珊瑚",
    "enName": "Sea Fan Coral",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "blue",
    "svg": "cards/w04.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w05": {
    "id": "w05",
    "number": 57,
    "code": "W05",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "花卉",
    "name": "晨露花",
    "csvName": "晨露花",
    "enName": "Dewdrop Blossom",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "blue"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/w05.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w06": {
    "id": "w06",
    "number": 58,
    "code": "W06",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "花卉",
    "name": "向阳菊",
    "csvName": "向阳菊",
    "enName": "Sunburst Daisy",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "yellow",
    "svg": "cards/w06.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w07": {
    "id": "w07",
    "number": 59,
    "code": "W07",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "矿石",
    "name": "紫水晶",
    "csvName": "紫水晶",
    "enName": "Amethyst Cluster",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray",
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/w07.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w08": {
    "id": "w08",
    "number": 60,
    "code": "W08",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "矿石",
    "name": "琥珀矿",
    "csvName": "琥珀矿",
    "enName": "Amber Ore",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/w08.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w09": {
    "id": "w09",
    "number": 61,
    "code": "W09",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "矿石",
    "name": "苔藓石",
    "csvName": "苔藓石",
    "enName": "Mossy Geode",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "gray"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "green"
        ],
        "animal": false
      }
    ],
    "theme": "gray",
    "svg": "cards/w09.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  },
  "w10": {
    "id": "w10",
    "number": 62,
    "code": "W10",
    "spirit": false,
    "whisper": true,
    "expansion": "crescendo",
    "category": "花卉",
    "name": "琉璃铃",
    "csvName": "琉璃铃",
    "enName": "Glassbell Flower",
    "points": [
      2,
      4
    ],
    "pattern": [
      {
        "q": 0,
        "r": 0,
        "stack": [
          "base",
          "red"
        ],
        "animal": true
      },
      {
        "q": -1,
        "r": 0,
        "stack": [
          "yellow"
        ],
        "animal": false
      }
    ],
    "theme": "red",
    "svg": "cards/w10.svg",
    "spiritRuleZh": "低语共栖：独居得 2 分；与动物或自然之灵同格得 5 分。",
    "spiritRuleEn": "Whisper coexistence: 2 pts alone; 5 pts if sharing a space with an Animal or Nature's Spirit cube."
  }
};
  var SANCTUARY_LIST = [
  {
    "id": "s01",
    "number": 1,
    "code": "S01",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "云巅飞瀑",
    "enName": "Cloud Waterfall",
    "stack": [
      "gray",
      "gray",
      "gray",
      "blue"
    ],
    "bonusColors": [
      "gray",
      "blue"
    ],
    "svg": "cards/s01.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 山脉/水域 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of gray/blue, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s02",
    "number": 2,
    "code": "S02",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "风车磨坊",
    "enName": "Windmill Sanctuary",
    "stack": [
      "yellow",
      "brown",
      "brown",
      "red"
    ],
    "bonusColors": [
      "yellow",
      "red"
    ],
    "svg": "cards/s02.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 田野/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of yellow/red, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s03",
    "number": 3,
    "code": "S03",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "古树神殿",
    "enName": "Elder Grove Temple",
    "stack": [
      "brown",
      "brown",
      "green",
      "red"
    ],
    "bonusColors": [
      "green",
      "red"
    ],
    "svg": "cards/s03.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 树冠/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of green/red, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s04",
    "number": 4,
    "code": "S04",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "镜湖灯塔",
    "enName": "Mirror Lake Beacon",
    "stack": [
      "blue",
      "gray",
      "gray",
      "red"
    ],
    "bonusColors": [
      "blue",
      "red"
    ],
    "svg": "cards/s04.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 水域/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of blue/red, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s05",
    "number": 5,
    "code": "S05",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "空中花园",
    "enName": "Hanging Gardens",
    "stack": [
      "yellow",
      "brown",
      "brown",
      "green"
    ],
    "bonusColors": [
      "green",
      "yellow"
    ],
    "svg": "cards/s05.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 树冠/田野 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of green/yellow, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s06",
    "number": 6,
    "code": "S06",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "翡翠峡谷",
    "enName": "Emerald Gorge",
    "stack": [
      "blue",
      "brown",
      "brown",
      "green"
    ],
    "bonusColors": [
      "blue",
      "green"
    ],
    "svg": "cards/s06.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 水域/树冠 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of blue/green, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s07",
    "number": 7,
    "code": "S07",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "金穗石塔",
    "enName": "Golden Cairn",
    "stack": [
      "yellow",
      "gray",
      "gray",
      "gray"
    ],
    "bonusColors": [
      "yellow",
      "gray"
    ],
    "svg": "cards/s07.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 田野/山脉 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of yellow/gray, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s08",
    "number": 8,
    "code": "S08",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "沃野水闸",
    "enName": "Oasis Canal Lock",
    "stack": [
      "blue",
      "yellow",
      "yellow",
      "blue"
    ],
    "bonusColors": [
      "blue",
      "yellow"
    ],
    "svg": "cards/s08.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 水域/田野 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of blue/yellow, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s09",
    "number": 9,
    "code": "S09",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "红岩古堡",
    "enName": "Redrock Citadel",
    "stack": [
      "gray",
      "gray",
      "red",
      "red"
    ],
    "bonusColors": [
      "gray",
      "red"
    ],
    "svg": "cards/s09.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 山脉/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of gray/red, and may host the final cube of matching Animal cards."
  },
  {
    "id": "s10",
    "number": 10,
    "code": "S10",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "苍松绝壁",
    "enName": "Alpine Pine Crag",
    "stack": [
      "gray",
      "gray",
      "brown",
      "green"
    ],
    "bonusColors": [
      "gray",
      "green"
    ],
    "svg": "cards/s10.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 山脉/树冠 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of gray/green, and may host the final cube of matching Animal cards."
  }
];
  var SANCTUARIES = {
  "s01": {
    "id": "s01",
    "number": 1,
    "code": "S01",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "云巅飞瀑",
    "enName": "Cloud Waterfall",
    "stack": [
      "gray",
      "gray",
      "gray",
      "blue"
    ],
    "bonusColors": [
      "gray",
      "blue"
    ],
    "svg": "cards/s01.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 山脉/水域 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of gray/blue, and may host the final cube of matching Animal cards."
  },
  "s02": {
    "id": "s02",
    "number": 2,
    "code": "S02",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "风车磨坊",
    "enName": "Windmill Sanctuary",
    "stack": [
      "yellow",
      "brown",
      "brown",
      "red"
    ],
    "bonusColors": [
      "yellow",
      "red"
    ],
    "svg": "cards/s02.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 田野/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of yellow/red, and may host the final cube of matching Animal cards."
  },
  "s03": {
    "id": "s03",
    "number": 3,
    "code": "S03",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "古树神殿",
    "enName": "Elder Grove Temple",
    "stack": [
      "brown",
      "brown",
      "green",
      "red"
    ],
    "bonusColors": [
      "green",
      "red"
    ],
    "svg": "cards/s03.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 树冠/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of green/red, and may host the final cube of matching Animal cards."
  },
  "s04": {
    "id": "s04",
    "number": 4,
    "code": "S04",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "镜湖灯塔",
    "enName": "Mirror Lake Beacon",
    "stack": [
      "blue",
      "gray",
      "gray",
      "red"
    ],
    "bonusColors": [
      "blue",
      "red"
    ],
    "svg": "cards/s04.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 水域/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of blue/red, and may host the final cube of matching Animal cards."
  },
  "s05": {
    "id": "s05",
    "number": 5,
    "code": "S05",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "空中花园",
    "enName": "Hanging Gardens",
    "stack": [
      "yellow",
      "brown",
      "brown",
      "green"
    ],
    "bonusColors": [
      "green",
      "yellow"
    ],
    "svg": "cards/s05.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 树冠/田野 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of green/yellow, and may host the final cube of matching Animal cards."
  },
  "s06": {
    "id": "s06",
    "number": 6,
    "code": "S06",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "翡翠峡谷",
    "enName": "Emerald Gorge",
    "stack": [
      "blue",
      "brown",
      "brown",
      "green"
    ],
    "bonusColors": [
      "blue",
      "green"
    ],
    "svg": "cards/s06.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 水域/树冠 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of blue/green, and may host the final cube of matching Animal cards."
  },
  "s07": {
    "id": "s07",
    "number": 7,
    "code": "S07",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "金穗石塔",
    "enName": "Golden Cairn",
    "stack": [
      "yellow",
      "gray",
      "gray",
      "gray"
    ],
    "bonusColors": [
      "yellow",
      "gray"
    ],
    "svg": "cards/s07.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 田野/山脉 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of yellow/gray, and may host the final cube of matching Animal cards."
  },
  "s08": {
    "id": "s08",
    "number": 8,
    "code": "S08",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "沃野水闸",
    "enName": "Oasis Canal Lock",
    "stack": [
      "blue",
      "yellow",
      "yellow",
      "blue"
    ],
    "bonusColors": [
      "blue",
      "yellow"
    ],
    "svg": "cards/s08.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 水域/田野 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of blue/yellow, and may host the final cube of matching Animal cards."
  },
  "s09": {
    "id": "s09",
    "number": 9,
    "code": "S09",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "红岩古堡",
    "enName": "Redrock Citadel",
    "stack": [
      "gray",
      "gray",
      "red",
      "red"
    ],
    "bonusColors": [
      "gray",
      "red"
    ],
    "svg": "cards/s09.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 山脉/建筑 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of gray/red, and may host the final cube of matching Animal cards."
  },
  "s10": {
    "id": "s10",
    "number": 10,
    "code": "S10",
    "sanctuary": true,
    "expansion": "crescendo",
    "name": "苍松绝壁",
    "enName": "Alpine Pine Crag",
    "stack": [
      "gray",
      "gray",
      "brown",
      "green"
    ],
    "bonusColors": [
      "gray",
      "green"
    ],
    "svg": "cards/s10.svg",
    "ruleZh": "可打破常规在单格逐层堆叠成4层圣所；建成后邻接 山脉/树冠 顶层每格 +3 分，并可收容同色动物牌最后 1 枚方块。",
    "ruleEn": "Build this 4-token Sanctuary stack. Once completed: +3 pts per adjacent top token of gray/green, and may host the final cube of matching Animal cards."
  }
};
  root.HARMONIES_CARD_LIST = CARD_LIST;
  root.HARMONIES_CARDS = CARDS;
  root.HARMONIES_SANCTUARY_LIST = SANCTUARY_LIST;
  root.HARMONIES_SANCTUARIES = SANCTUARIES;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CARD_LIST: CARD_LIST,
      CARDS: CARDS,
      SANCTUARY_LIST: SANCTUARY_LIST,
      SANCTUARIES: SANCTUARIES,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
