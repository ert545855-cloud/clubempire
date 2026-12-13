export const routes={
 local:{name:'Türkiye',cost:200000,hours:2,bonus:0},
 west:{name:'Portekiz',cost:400000,hours:4,bonus:3},
 south:{name:'Brezilya',cost:650000,hours:6,bonus:6}
};
export function terms(price:bigint,wage:bigint,days:number){
 const long=days===120,short=days===60;
 const agent=price*(long?3n:short?1n:0n)/100n;
 const signing=price*(long?5n:short?1n:0n)/100n;
 const salary=(wage*(long?88n:short?95n:100n)+99n)/100n;
 return {agent,signing,salary,total:price+agent+signing};
}
