-- Extend the existing unpaid contact check for chat and offer notes.
-- Paid-order authorisation stays in assert_marketplace_message_allowed.
create or replace function public.marketplace_message_is_blocked(
  p_body text,
  p_allow_phone boolean default false
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_text text := coalesce(trim(p_body), '');
  v_scan text;
  v_price_context boolean;
  v_skip_location_rules boolean;
  v_allow_contact boolean := coalesce(p_allow_phone, false);
begin
  if v_text = '' then
    return true;
  end if;

  -- Check before the measurement exception, including combined message fragments.
  if not v_allow_contact then
    if v_text ~ '(?:\+?\d[\d\s().-]{7,}\d)'
       or v_text ~* '\y(?:phone|mobile|telephone|contact|whatsapp)\s*(?:number|no|num)\y'
       or v_text ~* '\y(?:your|ur|my)\s+(?:number|digits|num|no)\y(?!\s+(?:of|one|1)\y)'
       or v_text ~* '\y(?:your|ur|my)\s+mobile\y(?!\s+(?:phone\s+)?(?:app|holder|stand|device|data|site|signal|screen)\y)'
       or v_text ~* '\y(?:(?:call|ring|phone|text)\s+(?:me|you)|give\s+(?:me|you)\s+a\s+(?:call|ring))\y'
       or v_text ~* '\ynumber\s+(?:to|i\s+can|can\s+i)\s+(?:call|ring|text|reach|contact)\y'
       or v_text ~* '\y(?:send|share|give|have|get|take)\s+(?:me\s+)?(?:your|ur)\s+phone\y(?!\s+(?:holder|stand|screen|charger)\y)'
       or v_text ~* '\y(?:can|could|may)\s+i\s+(?:have|get|take)\s+a\s+number\y(?!\s+of\y)'
    then
      return true;
    end if;
  end if;

  if v_text ~* '\y\d+(?:\.\d+)?\s*(?:kg|kgs|kilograms?|cm|mm|m|metres?|meters?|miles?|mi|hours?|hrs?|hr)\y' then
    return false;
  end if;

  v_price_context := public.marketplace_message_has_price_context(v_text);
  v_skip_location_rules :=
    v_price_context
    and not public.marketplace_message_has_street_terms(v_text)
    and not public.marketplace_message_has_address_intent(v_text);

  v_scan := v_text;
  if v_allow_contact then
    v_scan := regexp_replace(
      v_text,
      '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}',
      ' ',
      'gi'
    );
  else
    if v_text ~* '\y[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\y' then
      return true;
    end if;
  end if;

  if v_scan ~* '(?:https?://|www\.)[^\s]+' then
    return true;
  end if;

  if v_scan ~* '\y(?:[a-z0-9-]+\.)+(?:com|co\.uk|net|org|io|me|app)(?:/[^\s]*)?\y' then
    return true;
  end if;

  if v_text ~ '(?:^|\s)@[A-Za-z0-9._]{2,}\y' then
    return true;
  end if;

  if v_text ~* '\ywhatsapp\y' then
    return true;
  end if;

  if v_text ~* '\y(?:telegram|signal|instagram|insta|facebook|fb|snapchat|tiktok|twitter|discord)\y' then
    return true;
  end if;

  if not v_allow_contact then
    if v_text ~* '\y(?:email me|message me on|contact me on|add me on|dm me|reach me on)\y' then
      return true;
    end if;
  end if;

  if v_text ~* '\y(?:pay outside equipd|pay off platform|outside equipd|off platform|direct payment)\y' then
    return true;
  end if;

  if v_text ~* '\y(?:bank transfer|wire transfer|sort code|account number|bacs|faster payment)\y' then
    return true;
  end if;

  if v_text ~* '\y(?:cash on collection|pay cash|pay in cash|cash payment|cash instead|can i pay cash|cash only|cash in hand)\y' then
    return true;
  end if;

  if v_text ~* '(?:£\s*[\d,]+(?:\.\d{1,2})?|[\d,]+(?:\.\d{1,2})?)\s+cash\y' then
    return true;
  end if;

  if v_text ~* '\y(?:paypal(?:\.me)?|venmo)\y' then
    return true;
  end if;

  if not v_skip_location_rules and not v_allow_contact then
    if v_text ~* '\y(?:GIR\s?0AA|[A-Z]{1,2}\d{1,2}[A-Z]?(?:\s+\d[A-Z]{2}|\d[A-Z]{2}))\y' then
      return true;
    end if;

    if v_text ~* '\y(?:(?:flat|unit|apartment)\s+\d+[A-Za-z]?(?:\s*,\s*|\s+)\d+|unit\s+\d+[A-Za-z]?\s*(?:,?\s*)?(?:industrial estate|business park)|(?:unit\s+\d+[A-Za-z]?\s*,?\s*)?(?:industrial estate|business park)|\d+[A-Za-z]?\s+(?:[\w''-]+\s+)*(?:road|avenue|crescent|terrace|high street)\y|\d+[A-Za-z]?\s+(?:[\w''-]+\s+)+street\y|\d+[A-Za-z]?\s+(?:[\w''-]+\s+)+(?:lane|drive|close|court|way|place)\y|\d+[A-Za-z]?\s+(?:[\w''-]+\s+)+(?:rd|st|ave|dr|ln)\y)' then
      return true;
    end if;

    if v_text ~* '\y(?:collect from my (?:house|home|address|place)|come to my (?:house|home|address|place)|(?:i''ll|i will)\s+send (?:you\s+)?my address|meet (?:at|me at)\s+my (?:house|home|address|place)|pick up from|collect at|my postcode is|(?:my\s+)?address is)\y' then
      return true;
    end if;
  end if;

  return false;
end;
$$;
