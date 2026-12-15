# Shipping catalog and retail fee sources

Updated 15 December 2026.

## Catalog and address rules

`server/shipping-rates.json` is the single frontend/backend source for destination labels, required address fields and the retail shipping amount. It contains all 249 current ISO 3166-1 countries and territories. The code set is the intersection of Unicode CLDR regular regions with territory numeric codes below 900; this excludes deprecated, aggregate and private-use region codes. English and Traditional Chinese names come from CLDR. Existing checkout country names are retained for saved-address compatibility; Macao uses the short shop labels `Macao` / `澳門`.

The three `requireCity`, `requireRegion` and `requirePostal` booleans derive from Google's libaddressinput `require` metadata (`C`, `S`, `Z`), inheriting the `ZZ` default `AC` when a country does not override it. See [Google's field definitions and defaults](https://github.com/google/libaddressinput/wiki/AddressValidationMetadata). We collect free-text address values and do not introduce postcode regular expressions or reject unrecognized spellings of states/localities.

Compatibility adjustments: Hong Kong continues to accept the complete address in the street field without requiring separate city, region or postcode fields. For the original 11 quoted destinations, a province/state is not newly required if the existing checkout did not require it. In particular, Japan and Malaysia retain optional separate province/state fields. Fields may become optional where the source metadata permits this, such as a separate city for Singapore. The street field must be nonempty and no longer imposes an arbitrary eight-character minimum on Chinese addresses.

Sources retrieved 15 December 2026 (SHA-256 fingerprints fix the exact data used):

| Dataset | Source | SHA-256 |
| --- | --- | --- |
| CLDR regular regions | [Source](https://raw.githubusercontent.com/unicode-org/cldr/main/common/validity/region.xml) | `e751e0eedd46b52c38f3cdb72b0fab61ac8b48e052e8b28ba74b6ac26c4c8cb1` |
| CLDR territory numeric codes | [Source](https://raw.githubusercontent.com/unicode-org/cldr/main/common/supplemental/supplementalData.xml) | `745150ec1408d50e1a272b65654a5dd645f3e60f5cc2898b576f725b28538d1a` |
| CLDR English region names | [Source](https://raw.githubusercontent.com/unicode-org/cldr/main/common/main/en.xml) | `f8cbf26964d0e349fc96d9e5a56292edcbaab25c8e64177ca4f111773dfb79cf` |
| CLDR Traditional Chinese region names | [Source](https://raw.githubusercontent.com/unicode-org/cldr/main/common/main/zh_Hant.xml) | `3be346c61c1960ceeb03cd199749fcaa93eaf0338469a76ed2cdec6b1728242c` |
| Google address requirements | [Source](https://raw.githubusercontent.com/google/libaddressinput/master/common/src/main/java/com/google/i18n/addressinput/common/RegionDataConstants.java) | `ae0c44ef06e64e32e5c2f74ac43e717e69256ee17bc9c6770546ef716e223416` |

## Retail shipping fees

`server/shipping-rate-provenance.json` records the published source URL and PDF SHA-256, reference weight band, source postal row, original postage, retail amount, dispatch warehouse, and any manual name alias for each matched destination. The Hongkong Post reference is **e-Express+ postage, effective 30 October 2026, over 90 g through 100 g inclusive**. A published postal tariff does not itself guarantee current carrier availability, dimensions, dispatch route or transit time.

- The original 11 quoted destinations retain their exact v3 prices, country names and warehouses. `pricingVersion` stays 3, and the shipping-binding input is unchanged, preserving existing payment sessions and receipts.
- Mainland China is HK$38 from the Shenzhen warehouse. This is a merchant budget estimate, not a live courier quotation: RMB25 postage × an estimated HK$1.17/RMB, plus HK$3 packaging and HK$5 handling/buffer, is HK$37.25 rounded up to HK$38.
- 185 additional destinations precisely match a country/territory row in the official Hongkong Post table. Their retail fee is the published 100 g postage plus HK$10 packaging/handling, rounded upward to a whole HK$10. Macao: HK$34.20 → HK$50; Taiwan: HK$39.90 → HK$50; New Zealand: HK$50.10 → HK$70.
- The remaining 52 ISO destinations use a merchant retail estimate of HK$98 per checkout. They remain orderable. The shop absorbs actual postage variance; this fallback is not represented as a carrier quotation.

Postal subregions are not silently equated with wider ISO destinations. For example, the Finland row is not applied to Åland, Caroline Islands is not guessed into Micronesia/Palau, Mariana Islands is not assumed to mean Northern Mariana Islands, Spitsbergen is not equated to all of Svalbard and Jan Mayen, and Tortola is not equated to all British Virgin Islands. Those destinations use the explicit retail fallback. The unmapped postal rows are retained in the provenance file for review.

These fixed retail fees apply once per checkout. Fulfillment must check actual packed weight, dimensions, postal eligibility and temporary service changes. Delivery timing remains an estimate; the storefront does not promise a universal seven-day arrival date. The existing policy explains how the shop contacts the customer and refunds an order if no delivery arrangement can be agreed.

## Attribution and licenses

Address-field metadata is adapted from **Google Inc., libaddressinput**. The project's [README](https://github.com/google/libaddressinput#license) licenses its data under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Changes made here are extraction of three required-field booleans, inheritance of defaults, and the compatibility adjustments described above. The fee decisions are independent shop policy and are not endorsed by Google or Unicode.

Country codes and localized names are adapted from **Unicode CLDR**, © Unicode, Inc., under Unicode License V3. The applicable copyright and permission notice follows.

```text
UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 2001–2026 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.

SPDX-License-Identifier: Unicode-3.0
```
