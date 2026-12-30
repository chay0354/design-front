type Counts=Record<string,number>
export type Report={
  metrics:{version:string;period:string;answers:number;attempts:number;fallbacks:Counts;errors:Counts;rejections:Counts}[]
  trends:{question:string;id:string;revision:string;before:number;after:number;totalBefore:number;totalAfter:number}[]
  synthetic:{version:string;suite:string;total:number;passed:number;blocked:number;compared:number;regressed:string[];improved:string[]}[]
}
const labels:Record<string,string>={
  design:'עיצוב',catalog:'קטלוג',qa:'הדמיות',service:'שירות',safety:'בטיחות',
  missing_measurement:'מידה חסרה',personal_planning:'תכנון אישי',service_unknown:'מידע שירות חסר',
  unverified_product:'מוצר לא מאומת',off_topic:'מחוץ לתחום',unknown_design:'חסר ידע עיצובי',unavailable:'השירות לא זמין',
  frame:'מסגור','copied the package room':'העתקת חדר החבילה',sameRoom:'זהות החדר',openingsKept:'פתחים',
  furnitureOk:'ריהוט',photoreal:'אמינות הצילום',onlyRequestedChanges:'שינויים נוספים',bedsOk:'מיטות',
  productFidelity:'נאמנות למוצר',wallOk:'קירות',noObviousRisk:'סיכון נראה',physicalPlausibility:'קנה מידה והתנגשויות',
  invalidQA:'תוצאת בקרה לא תקינה',provider:'שגיאת שירות',reference:'תמונת ייחוס',manifest:'רשימת פריטים',
  preflight:'חסר מידע לפני יצירה',other:'אחר',UNVERIFIED_PRODUCT_DATA:'נתוני מוצר או קישור',OUTDATED_SERVICE:'שירות לא מעודכן',NO_APPROVED_GUIDANCE:'מקור חסר'
}
const list=(counts:Counts)=>Object.entries(counts).map(([k,v])=>(labels[k]||k)+' '+v).join(' · ')
export function EllaReport({report,gaps}:{report?:Report;gaps:{category:string;status:string;aggregate_occurrence_count:number}[]}){
  const count=(status:string)=>gaps.filter(g=>g.status===status).length
  const categories:Counts={}
  for(const gap of gaps)categories[gap.category]=(categories[gap.category]||0)+1
  const repeats=gaps.reduce((sum,g)=>sum+Math.max(0,g.aggregate_occurrence_count-1),0)
  return <details className="mt-3 text-sm space-y-2 break-words">
    <summary className="cursor-pointer">דוח איכות והשוואת גרסאות</summary>
    {!!gaps.length && <>
      <p>{list(categories)}</p>
      <p>ממתינים לבדיקה {count('QA_pending')} · בתיקון {count('draft_new_or_update')} · חזרות בתוך חודש {repeats} · שיעור פתרון {Math.round(100*count('resolved')/gaps.length)}%</p>
    </>}
    {!report?.metrics.length && <p>אין נתוני שימוש לציון בתקופה זו.</p>}
    {report?.metrics.map(m=><div className="border-t pt-2" key={m.period+m.version}>
      <p dir="ltr">{m.period} · {m.version}</p>
      {!!m.answers && <p>תשובות {m.answers}</p>}
      {!!Object.keys(m.fallbacks).length && <p>מענים חלופיים · {list(m.fallbacks)}</p>}
      {!!Object.keys(m.errors).length && <p>פערי מקור · {list(m.errors)}</p>}
      {!!m.attempts && <p>ניסיונות שנדחו {m.attempts} · ייתכנו כמה סיבות לניסיון · {list(m.rejections)}</p>}
    </div>)}
    {report?.trends.map((t,i)=><div key={i} className="border-t pt-2">
      <p>{t.question} · {t.id} · {t.revision}</p>
      <p>שכיחות מתוך התשובות שנמדדו לפני הפרסום {t.before}/{t.totalBefore} ואחריו {t.after}/{t.totalAfter}</p>
      <p>שינוי של {((t.after/t.totalAfter-t.before/t.totalBefore)*100).toFixed(2)} נקודות אחוז</p>
    </div>)}
    {report?.synthetic.map(s=><div key={s.suite+s.version} className="border-t pt-2">
      <p>תרחישי ניסיון · {s.suite} · {s.version}</p>
      <p>עברו {s.passed} · נכשלו {s.total-s.passed-s.blocked} · חסומים {s.blocked}</p>
      {!!s.compared && <p>מול הגרסה הקודמת באותו סט, {s.compared} תרחישים משותפים · השתפרו {s.improved.join(', ')||0} · נסוגו {s.regressed.join(', ')||0}</p>}
    </div>)}
  </details>
}
