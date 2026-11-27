# Chat bot FAQs

One file per FAQ. The file name is the key (`motiv-price.md` has `key: motiv-price`); keep keys stable, because
the site syncs FAQs to the database by key on the first chat request after a deploy. Files starting with `_` are skipped.

```
---
key: motiv-price
question: How much does Motiv Pro cost?
audience: [public]            # public, customer, partner, staff, admin
source: /motiv#plans          # the page the answer comes from
tags: [motiv, price, plans]   # extra single words to match
actions: [motiv-pricing]      # optional
featured: true                # optional: offered when the chat opens
sort: 20                      # optional: lower first among featured
---
Short, plain answer in Markdown (800 characters at most).
```

If an admin edited an FAQ on the site, a code change to it does not replace the admin version; the admin
picks which one wins. See docs/chat-bot.md.
