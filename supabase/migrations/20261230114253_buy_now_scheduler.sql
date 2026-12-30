-- Only schedule where the existing authenticated Equipd worker is configured.
do $setup$
begin
 if to_regclass('vault.decrypted_secrets') is null or to_regclass('cron.job') is null then return; end if;
 if not exists(select from vault.decrypted_secrets where name='seller_followups_url'
   and decrypted_secret='https://mhwvzovxlqimcuxvyyjf.supabase.co/functions/v1/seller-followups') then return; end if;
 perform cron.schedule('equipd-buy-now','* * * * *',$job$
   select net.http_post(
     url:='https://mhwvzovxlqimcuxvyyjf.supabase.co/functions/v1/buy-now',
     headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||decrypted_secret),
     body:='{}'::jsonb,timeout_milliseconds:=50000)
   from vault.decrypted_secrets where name='seller_followups_secret';
 $job$);
end $setup$;
