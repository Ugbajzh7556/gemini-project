  // navigation is generated once so sidebar and bottom bar never drift apart
  (() => {
    const tabs = [['home', 'house', 'الرئيسية'], ['alarms', 'alarm-clock', 'المنبهات'], ['focus', 'timer', 'التركيز'], ['habits', 'sprout', 'العادات'], ['stats', 'chart-column', 'الإحصائيات'], ['settings', 'settings', 'الإعدادات']];
    const btn = ([k, i, n]) => `<button data-a="tab" data-v="${k}" data-nav="${k}">${ic(i, 21)}<span>${n}</span></button>`;
    $('.sidebar nav').innerHTML = tabs.map(btn).join('');
    $('.bottom-nav').innerHTML = tabs.slice(0, 5).map(btn).join('');
    $('.brand span').innerHTML = ic('alarm-clock', 20);
    $('#fab').innerHTML = ic('plus', 26);
    $('.pulse span').innerHTML = ic('bell-ring', 46);
  })();
