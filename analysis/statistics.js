// FEDViz — analysis/statistics.js
function barTest(samples) {
  const groups = samples.filter(v => v.length);
  if (groups.length < 2) return null;
  const two = groups.length === 2;
  const name = two ? 'Welch t-test' : 'One-way ANOVA';
  const unavailable = reason => ({label: name + ' · ' + reason});
  if (groups.some(v => v.length < 2)) return unavailable('insufficient n');
  const means = groups.map(mean);
  const ss = groups.map((v,i) => v.reduce((sum,x) => sum+(x-means[i])**2,0));
  let p;
  if (two) {
    const [a,b] = ss.map((s,i) => s/(groups[i].length-1)/groups[i].length);
    if (a+b === 0) return unavailable('zero within-group variance');
    const df = (a+b)**2/(a*a/(groups[0].length-1)+b*b/(groups[1].length-1));
    const t2 = (means[0]-means[1])**2/(a+b);
    p = jStat.ibeta(df/(df+t2),df/2,0.5);
  } else {
    const n = groups.reduce((sum,v) => sum+v.length,0);
    const grand = means.reduce((sum,v,i) => sum+v*groups[i].length,0)/n;
    const within = ss.reduce((a,b) => a+b,0);
    if (within === 0) return unavailable('zero within-group variance');
    const between = means.reduce((sum,v,i) => sum+groups[i].length*(v-grand)**2,0);
    const d1 = groups.length-1, d2 = n-groups.length;
    const f = (between/d1)/(within/d2);
    p = jStat.ibeta(d2/(d2+d1*f),d2/2,d1/2);
  }
  if (!Number.isFinite(p)) return unavailable('undefined');
  const pLabel = p < 0.0001 ? 'p < 0.0001' : 'p = ' + Number(p.toPrecision(3));
  return {label: name + ' · ' + pLabel, name, p, pLabel};
}
const chanceLine={type:'line',xref:'paper',x0:0,x1:1,yref:'y',y0:0.5,y1:0.5,line:{color:'#bfc3c8',width:1,dash:'dash'}};
