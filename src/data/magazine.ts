export type MagazineArticle = {id:string;category:string;status:'draft'|'scheduled'|'published';publishAt:string|null;title:string;subtitle:string;image:string;body:string;minAge:number|null;maxAge:number|null;newsletter:boolean}
export const MAGAZINE_CATEGORIES=['THE DESIGN EDIT','SEASONAL EDIT','STUDIO PICKS','STUDIO NOTES']
