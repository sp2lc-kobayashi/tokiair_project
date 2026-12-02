/**
 * データの深い複製。structuredClone は Vue の reactive(Proxy)を複製できず、ブラウザで例外になるため、
 * JSON を経由する。ScheduleData は JSON で保存できる値だけで作っているので、これで足りる。
 */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
