// 1900 - 2100 纯本地离线农历、二十四节气与节日算法（零网络依赖）

const LUNAR_INFO = [
  0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
  0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
  0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
  0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
  0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
  0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,
  0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
  0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,
  0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
  0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x055c0,0x0ab60,0x096d5,0x092e0,
  0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
  0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
  0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
  0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
  0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
  0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06b20,0x1a6c4,0x0aae0,
  0x0a2e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,
  0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,
  0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,
  0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a2d0,0x0d150,0x0f252,
  0x0d520
];

const SOLAR_TERM_NAMES = [
  '小寒','大寒','立春','雨水','惊蛰','春分',
  '清明','谷雨','立夏','小满','芒种','夏至',
  '小暑','大暑','立秋','处暑','白露','秋分',
  '寒露','霜降','立冬','小雪','大雪','冬至'
];

const SOLAR_TERM_INFO = [
  0,21208,42467,63836,85337,107014,128867,150921,
  173149,195551,218072,240693,263343,285989,308563,331033,
  353350,375494,397447,419210,440795,462224,483532,504758
];

const LUNAR_MONTHS = ['正','二','三','四','五','六','七','八','九','十','冬','腊'];
const LUNAR_DAYS_1 = ['日','一','二','三','四','五','六','七','八','九','十'];
const LUNAR_DAYS_2 = ['初','十','廿','卅'];
const GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const ZODIAC = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
const WEEKDAYS_FULL = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
const WEEKDAYS_SHORT = ['周日','周一','周二','周三','周四','周五','周六'];
const MONTHS_EN = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];

const SOLAR_FESTIVALS = {
  '01-01': '元旦',
  '02-14': '情人节',
  '03-08': '妇女节',
  '03-12': '植树节',
  '04-01': '愚人节',
  '05-01': '劳动节',
  '05-04': '青年节',
  '06-01': '儿童节',
  '07-01': '建党节',
  '08-01': '建军节',
  '09-10': '教师节',
  '10-01': '国庆节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
  '12-31': '跨年夜'
};

const LUNAR_FESTIVALS = {
  '1-1': '春节',
  '1-15': '元宵节',
  '2-2': '龙抬头',
  '5-5': '端午节',
  '7-7': '七夕',
  '7-15': '中元节',
  '8-15': '中秋节',
  '9-9': '重阳节',
  '12-8': '腊八节',
  '12-23': '小年'
};

function lYearDays(y) {
  let sum = 348;
  const info = LUNAR_INFO[y - 1900];
  for (let i = 0x8000; i > 0x8; i >>= 1) {
    sum += (info & i) ? 1 : 0;
  }
  return sum + leapDays(y);
}

function leapMonth(y) {
  return LUNAR_INFO[y - 1900] & 0xf;
}

function leapDays(y) {
  if (leapMonth(y)) {
    return (LUNAR_INFO[y - 1900] & 0x10000) ? 30 : 29;
  }
  return 0;
}

function monthDays(y, m) {
  return (LUNAR_INFO[y - 1900] & (0x10000 >> m)) ? 30 : 29;
}

function getSolarTerm(year, month, day) {
  const baseUtc = Date.UTC(1900, 0, 6, 2, 5);
  const idx1 = (month - 1) * 2;
  const idx2 = idx1 + 1;
  for (const idx of [idx1, idx2]) {
    const ms = 31556925974.7 * (year - 1900) + SOLAR_TERM_INFO[idx] * 60000;
    const dt = new Date(baseUtc + ms);
    if (dt.getUTCDate() === day) {
      return SOLAR_TERM_NAMES[idx];
    }
  }
  return '';
}

function formatLunarDay(day) {
  if (day === 10) return '初十';
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  return LUNAR_DAYS_2[Math.floor(day / 10)] + LUNAR_DAYS_1[day % 10];
}

export function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, delta) {
  const dt = parseDateKey(key);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

export function diffDays(fromKey, toKey) {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function getDayOfYear(date) {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const cur = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((cur - start) / 86400000) + 1;
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

export function getDateInfo(dateKey) {
  const dt = parseDateKey(dateKey);
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const dow = dt.getDay();
  const dayOfYear = getDayOfYear(dt);
  const totalDaysInYear = isLeapYear(y) ? 366 : 365;

  let lunarMonthText = '';
  let lunarDayText = '';
  let lunarFull = '';
  let gzYear = '';
  let zodiac = '';
  let lunarFestival = '';

  if (y >= 1900 && y <= 2100) {
    let offset = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 31)) / 86400000);
    let ly = 1900;
    let temp = 0;
    for (ly = 1900; ly < 2101 && offset > 0; ly++) {
      temp = lYearDays(ly);
      offset -= temp;
    }
    if (offset < 0) {
      offset += temp;
      ly--;
    }

    const leap = leapMonth(ly);
    let isLeap = false;
    let lm = 1;
    for (lm = 1; lm < 13 && offset > 0; lm++) {
      if (leap > 0 && lm === (leap + 1) && !isLeap) {
        --lm;
        isLeap = true;
        temp = leapDays(ly);
      } else {
        temp = monthDays(ly, lm);
      }
      if (isLeap && lm === (leap + 1)) isLeap = false;
      offset -= temp;
    }
    if (offset === 0 && leap > 0 && lm === leap + 1) {
      if (isLeap) isLeap = false;
      else {
        isLeap = true;
        --lm;
      }
    }
    if (offset < 0) {
      offset += temp;
      --lm;
    }
    const ld = offset + 1;

    lunarMonthText = (isLeap ? '闰' : '') + LUNAR_MONTHS[lm - 1] + '月';
    lunarDayText = formatLunarDay(ld);
    lunarFull = lunarMonthText + lunarDayText;
    gzYear = GAN[(ly - 4) % 10] + ZHI[(ly - 4) % 12] + '年';
    zodiac = ZODIAC[(ly - 4) % 12];

    if (!isLeap) {
      lunarFestival = LUNAR_FESTIVALS[`${lm}-${ld}`] || '';
      // 除夕：腊月最后一天
      if (lm === 12 && ld === monthDays(ly, 12)) {
        lunarFestival = '除夕';
      }
    }
  }

  const mmdd = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const solarFestival = SOLAR_FESTIVALS[mmdd] || '';
  const solarTerm = (y >= 1900 && y <= 2100) ? getSolarTerm(y, m, d) : '';

  const tags = [];
  if (lunarFestival) tags.push(lunarFestival);
  if (solarFestival && solarFestival !== lunarFestival) tags.push(solarFestival);
  if (solarTerm && !tags.includes(solarTerm)) tags.push(solarTerm);

  return {
    key: dateKey,
    year: y,
    month: m,
    day: d,
    dayStr: String(d).padStart(2, '0'),
    monthEn: MONTHS_EN[m - 1],
    weekdayFull: WEEKDAYS_FULL[dow],
    weekdayShort: WEEKDAYS_SHORT[dow],
    isWeekend: dow === 0 || dow === 6,
    dayOfYear,
    totalDaysInYear,
    lunarMonth: lunarMonthText,
    lunarDay: lunarDayText,
    lunarFull,
    gzYear,
    zodiac,
    solarTerm,
    festival: tags[0] || '',
    tags,
  };
}
