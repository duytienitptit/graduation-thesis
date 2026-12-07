'use client';

import { FormEvent, useState } from 'react';
import { Loading, PageTitle, Pager, time, useLoad } from '@/components/admin-ui';
import { RoleGate } from '@/components/role-gate';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api, money } from '@/lib/api';
import { discountError } from '@/lib/discounts';

interface Discount {
  id:string; code:string; kind:'PERCENT'|'FIXED'; value:number; maxUses:number; minimumTotal:number;
  expiresAt:string|null; active:boolean; note:string; reservedUses:number; redeemedUses:number;
}
const offer=(item:Pick<Discount,'kind'|'value'>)=>item.kind==='PERCENT'?`${item.value}%`:money(item.value);
function DiscountCodes() {
  const [page,setPage]=useState(1);
  const {data,error,reload}=useLoad(()=>api<{items:Discount[];total:number}>(`/discount-codes?page=${page}`),[page]);
  const [code,setCode]=useState(''); const [kind,setKind]=useState<'PERCENT'|'FIXED'>('PERCENT');
  const [value,setValue]=useState(''); const [maxUses,setMaxUses]=useState('1'); const [minimumTotal,setMinimumTotal]=useState('0');
  const [expiry,setExpiry]=useState(''); const [note,setNote]=useState(''); const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState(''); const [notice,setNotice]=useState('');
  async function create(e:FormEvent) {
    e.preventDefault();setBusy(true);setFailure('');setNotice('');
    try {
      const created=await api<Discount>('/discount-codes',{method:'POST',body:JSON.stringify({code,kind,value:Number(value),maxUses:Number(maxUses),minimumTotal:Number(minimumTotal),...(expiry?{expiresAt:new Date(expiry).toISOString()}:{}),note})});
      setCode('');setValue('');setNote('');setNotice(`Đã tạo mã ${created.code}. Bạn có thể sao chép mã hoặc lời nhắn để gửi cho khách.`);setPage(1);reload();
    } catch(e) {setFailure(discountError(e));} finally {setBusy(false);}
  }
  function generate() {const bytes=crypto.getRandomValues(new Uint8Array(6));setCode('FAX-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase());}
  async function copy(item:Discount,message=false) {
    try {await navigator.clipboard.writeText(message?`FaxTech gửi bạn mã ${item.code}, giảm ${offer(item)}${item.minimumTotal?` cho đơn từ ${money(item.minimumTotal)}`:''}${item.expiresAt?`, hạn dùng ${time(item.expiresAt)}`:''}. Nhập mã tại bước đặt cọc, trước khi tạo QR. Mỗi tài khoản dùng một lần; áp dụng khi mã còn lượt.`:item.code);setNotice(message?'Đã sao chép lời nhắn. Bạn có thể gửi cho khách.':`Đã sao chép mã ${item.code}.`);setFailure('');}
    catch {setFailure(`Chưa sao chép được. Bạn có thể chọn mã ${item.code} để sao chép thủ công.`);}
  }
  async function toggle(item:Discount) {setBusy(true);setFailure('');try{await api(`/discount-codes/${item.id}`,{method:'PATCH',body:JSON.stringify({active:!item.active})});reload();}catch(e){setFailure(discountError(e));}finally{setBusy(false);}}
  return <div className="mx-auto max-w-6xl">
    <PageTitle title="Mã giảm giá" text="Tự đặt mã và mức giảm, rồi sao chép để gửi cho khách. Khách chỉ cần nhập mã trước khi tạo QR đặt cọc."><Button variant="outline" onClick={reload}>Làm mới danh sách</Button></PageTitle>
    <section className="rounded-md border border-border p-5 sm:p-6" aria-label="Tạo mã giảm giá">
      <h2 className="text-xl font-medium">Tạo mã giảm giá</h2>
      <form onSubmit={create} className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><FieldLabel><span>Mã giảm giá *</span><Input required pattern="[A-Z0-9][A-Z0-9_-]{2,39}" minLength={3} maxLength={40} value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="Ví dụ: FAXTECH10" autoCapitalize="characters" autoComplete="off" spellCheck={false} /></FieldLabel><Button type="button" variant="outline" onClick={generate} className="mt-2">Sinh mã ngẫu nhiên</Button><p className="mt-2 text-sm text-muted-foreground">Từ 3–40 kí tự: chữ, số, dấu gạch ngang hoặc gạch dưới.</p></div>
        <FieldLabel><span>Loại giảm giá *</span><Select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setValue('');}}><option value="PERCENT">Giảm theo phần trăm (%)</option><option value="FIXED">Giảm số tiền (VNĐ)</option></Select></FieldLabel>
        <FieldLabel><span>Mức giảm {kind==='PERCENT'?'(%)':'(VNĐ)'} *</span><Input required type="number" min={1} max={kind==='PERCENT'?99:100000000} step={1} value={value} onChange={e=>setValue(e.target.value)} placeholder={kind==='PERCENT'?'Ví dụ: 10':'Ví dụ: 50000'} /></FieldLabel>
        <FieldLabel><span>Tổng số lượt sử dụng *</span><Input required type="number" min={1} max={1000000} step={1} value={maxUses} onChange={e=>setMaxUses(e.target.value)} /></FieldLabel>
        <FieldLabel><span>Giá trị đơn tối thiểu (VNĐ)</span><Input required type="number" min={0} max={1000000000} step={1} value={minimumTotal} onChange={e=>setMinimumTotal(e.target.value)} /></FieldLabel>
        <FieldLabel><span>Hạn sử dụng</span><Input type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)} /><span className="font-normal text-muted-foreground">Để trống nếu không giới hạn thời gian.</span></FieldLabel>
        <FieldLabel><span>Ghi chú nội bộ</span><Input value={note} onChange={e=>setNote(e.target.value)} maxLength={120} placeholder="Ví dụ: tặng khách đặt lại" /></FieldLabel>
        <p className="text-sm text-muted-foreground sm:col-span-2">Mỗi tài khoản dùng một lần cho mỗi mã. Lượt được giữ khi khách tạo QR để tránh vượt giới hạn. Khoản cọc sau giảm cần từ 1.000đ.</p>
        <div className="sm:col-span-2"><Button disabled={busy} type="submit">{busy?'Đang xử lí…':'Tạo mã giảm giá'}</Button></div>
      </form>
    </section>
    {failure&&<ErrorNote className="mt-4">{failure}</ErrorNote>}
    {notice&&<p role="status" className="mt-4 break-words rounded-md border border-border p-4 text-sm">{notice}</p>}
    <section className="mt-8" aria-label="Danh sách mã giảm giá">
      <h2 className="mb-4 text-xl font-medium">Mã đã tạo</h2><Loading data={data} error={error} />
      {data&&!data.items.length&&<p className="rounded-md border border-border p-5 text-sm text-muted-foreground">Chưa có mã giảm giá. Tạo mã ở trên rồi sao chép để gửi cho khách.</p>}
      {data&&!!data.items.length&&<ul className="divide-y divide-border rounded-md border border-border">{data.items.map(item=>{
        const expired=!!item.expiresAt&&new Date(item.expiresAt)<=new Date();const full=item.reservedUses>=item.maxUses;
        return <li key={item.id} className="grid gap-4 p-5 lg:grid-cols-[1fr_1fr_auto]">
          <div className="min-w-0"><p className="break-all font-medium">{item.code}</p><p className="mt-1 text-sm">Giảm {offer(item)}{item.minimumTotal?` · Đơn từ ${money(item.minimumTotal)}`:''}</p>{item.note&&<p className="mt-2 break-words text-sm text-muted-foreground">{item.note}</p>}</div>
          <div className="text-sm"><Badge tone={!item.active||expired?'neutral':full?'pending':'success'}>{!item.active?'Đã ngừng':expired?'Hết hạn':full?'Hết lượt':'Đang áp dụng'}</Badge><p className="mt-2">{item.redeemedUses} đã dùng · {item.reservedUses-item.redeemedUses} đang giữ · {Math.max(0,item.maxUses-item.reservedUses)} còn lại</p><p className="mt-1 text-muted-foreground">{item.expiresAt?`Hạn dùng: ${time(item.expiresAt)}`:'Không giới hạn thời gian'}</p></div>
          <div className="flex flex-wrap items-start gap-2 lg:max-w-64"><Button variant="outline" disabled={!item.active||expired||full} onClick={()=>copy(item)}>Sao chép mã</Button><Button variant="outline" disabled={!item.active||expired||full} onClick={()=>copy(item,true)}>Sao chép lời nhắn</Button><Button variant="ghost" disabled={busy} onClick={()=>toggle(item)}>{item.active?'Ngừng mã':'Bật mã'}</Button></div>
        </li>;
      })}</ul>}
      {data&&<Pager page={page} setPage={setPage} count={data.items.length} />}
    </section>
  </div>;
}
export default function DiscountCodesPage(){return <RoleGate roles={['ADMIN']}>{()=> <DiscountCodes />}</RoleGate>;}
