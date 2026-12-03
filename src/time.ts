export type DayPhase = 'day' | 'dusk' | 'night';

export function seasideTime(now = Date.now()) {
  const hour = new Date(now).getHours();
  if (hour < 6 || hour >= 20)
    return {
      phase: 'night' as DayPhase,
      icon: 'moon',
      label: '夜色 · 小屋亮着灯',
      heading: '夜色渐浓，小小的陪伴还在。',
      caption: '海浪轻轻，小屋为你留着一盏灯。',
      greeting: '忙完了就歇一歇，我在这里陪着你。',
    };
  if (hour >= 17)
    return {
      phase: 'dusk' as DayPhase,
      icon: 'sun',
      label: '日落 · 海风很温柔',
      heading: '日落之前，收集一点小快乐。',
      caption: '把今天的小事，讲给晚风听。',
      greeting: '快看，海面被夕阳染成了蜜糖色。',
    };
  return {
    phase: 'day' as DayPhase,
    icon: 'sun',
    label: hour < 12 ? '早安 · 新的一天' : '午后 · 微风刚刚好',
    heading: hour < 12 ? '早安，今天也有小小的陪伴。' : '平凡的一天，也有小小的陪伴。',
    caption: hour < 12 ? '伸个懒腰，和今天打个招呼。' : '慢慢来，我们还有一整个下午。',
    greeting: hour < 12 ? '早呀，小钳子已经准备好迎接今天啦。' : '今天也想和你待在一起。',
  };
}

// Calendar days stay intuitive across midnight and daylight-saving transitions.
export function daysTogether(createdAt: number, now = Date.now()): number {
  const day = (at: number) => {
    const date = new Date(at);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return Math.max(1, Math.round((day(now) - day(createdAt)) / 86_400_000) + 1);
}

export function formatCountdown(seconds: number): string {
  seconds = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
