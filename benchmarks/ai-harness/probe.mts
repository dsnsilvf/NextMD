import { createDefaultRegistry } from '@nextmd/components';
import { UNIVERSAL_PROPS } from '@nextmd/core';
const r: any = createDefaultRegistry();
for (const c of r.categories()) console.log(c+':', r.all().filter((x: any) => x.category === c).map((x: any) => x.name).join(' '));
console.log(UNIVERSAL_PROPS.map((u: any) => u.name).join(' '));
const s = r.all().find((x: any) => x.name === 'button'); console.log(JSON.stringify(s.props.slice(0,4)), Object.keys(s));
