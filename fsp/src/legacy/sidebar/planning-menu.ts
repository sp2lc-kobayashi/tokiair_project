// @ts-nocheck
/**
 * サイドバーで、ダイヤの作成操作と、出力・確認ページの操作を分ける。
 */

const sidebarPlanningMenu = document.querySelector('.sidebar-planning-menu');
function addSidebarActionGroup(title, ids, kind) {
  const section = document.createElement('section');
  section.className = 'sidebar-action-group sidebar-action-' + kind;
  section.setAttribute('aria-label', title);
  const heading = document.createElement('h3');
  heading.textContent = title;
  const buttons = document.createElement('div');
  buttons.className = 'sidebar-action-buttons';
  section.append(heading, buttons);
  sidebarPlanningMenu.appendChild(section);
  for (const id of ids) {
    const button = $(id);
    if (button) buttons.appendChild(button);
  }
}
addSidebarActionGroup(
  '作成・編集',
  ['create-plan', 'charters-open', 'events-open', 'aog-open', 'palette-open', 'settings-open'],
  'input'
);
addSidebarActionGroup('出力・確認', ['integrated-open', 'route-timetable-open'], 'output');
for (const footer of sidebarPlanningMenu.querySelectorAll('.sidebar-settings-footer'))
  if (!footer.children.length) footer.remove();
