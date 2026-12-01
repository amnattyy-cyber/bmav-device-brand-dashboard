export function reportMetrics(values:number[], previous:number[], target:number, day:number, days:number, previousDays:number) {
 const sum=(a:number[],n:number)=>a.slice(0,n).reduce((s,v)=>s+v,0);
 const actual=sum(values,day), matchedDays=Math.min(day,previousDays), currentMatched=sum(values,matchedDays),base=sum(previous,matchedDays);
 return {actual,currentMatched,base,matchedDays,rate:base>0?(currentMatched/base-1)*100:null,latest:values[day-1]??0,dailyTarget:target/days,elapsed:day/days*100,achievement:target>0?actual/target*100:null,runrate:day?actual/day*days:0,passed:target>0?values.slice(0,day).filter(v=>v>=target/days).length:null};
}
