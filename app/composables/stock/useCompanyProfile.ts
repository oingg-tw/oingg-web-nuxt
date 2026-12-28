// 只留頁面真的會讀的欄位（2026-10-08 盤點刪了 22 個沒人讀的：董事長、發言人、地址、電話、股務代理…）：這份物件
// 會進每個個股頁的 SSR payload。metricDataType 留著（2026-09-22 的決定，見下）。
export interface NormalizedCompanyProfile {
  name: string | null
  shortName: string | null
  // 證交所類股代碼（生態系詞彙表：sectorCode，中文「類股」；2026-10-11 內部名稱也跟著改），類股名稱查 SECTORS。listedDate 讀的是上游的 listingDate。
  // 實收資本、股數那四個欄位與 auditingFirm 2026-11-03 拿掉：沒有地方讀，卻用 BigInt()／String() 轉了一遍（String(null) 還會變成 "null"）
  // sectorName、establishedDate 2026-11-08 拿掉：一樣沒有地方讀（數據中台盤點 /companies/profile 的讀者時查到）
  // 沒有類股是 null（原本 String(null) 會變成字面上的 "null"）
  sectorCode: string | null
  // sii 上市、otc 上櫃、rotc 興櫃（2026-11-27 加：六面向只算上市櫃，指標速覽要在伺服器那一刻就知道興櫃不畫那張卡片）
  market: string | null
  listedDate: Date | null
  // financialReportType／financialReportTypeName 2026-10-10 刪掉：從來沒有地方讀它們，而上游同日改名成 declaredDataType 時
  // 編碼方向也反了（舊的交易所代碼 "1"＝合併，新的 MOPS 編號 "2"＝合併，跟 metricDataType 同向）。要顯示「合併／個別」時
  // 讀 declaredDataTypeName（useCompanyProfileDetail 已經在讀）：代碼 declaredDataType 業務中台 506f4ff 拿掉了（2026-11-09）。
  // Which basis this company's METRICS were computed on, added 2026-09-22 (21fdd2d4). Distinct
  // from the two fields above, which describe what the company FILES: 249 companies file only
  // individual statements and so had no computed metrics at all until analysis-ts（數據中台's
  // predecessor）started deriving them from the individual report.
  //
  // This is the field to check before labelling anything「個別報表」: "2"＝合併, "1"＝個別（the glossary's
  // 財報口徑; 個體 is a third kind the ecosystem has never collected）. Nothing on the site reads it today.
  metricDataType: string | null
  // 公司目錄已經沒有、只剩離開市場名單上的名稱與市場（日月光 2311）：基本資料這種只有現在的公司才有的頁與卡片不列
  departed: boolean
  // 面額（parValue、parValueCurrency、isNoParValue）2026-11-08 不讀了：唯一的讀者是摘要卡那句，使用者「Summary不該放說明文字」
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  const date = new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date
}

// Real backend responses can't carry Date over JSON, so the raw payload arrives
// as ISO date strings — hydrate it into the typed shape here.
function hydrateCompanyProfile(raw: Record<string, unknown>): NormalizedCompanyProfile {
  // 全名 companyFullName、簡稱 companyName
  const name = raw.companyFullName
  const shortName = raw.companyName
  return {
    // 不再用 String()：null 會變成字面上的 "null" 名稱（業務中台 f750e92）
    name: typeof name === 'string' ? name : null,
    shortName: typeof shortName === 'string' ? shortName : null,
    sectorCode: typeof raw.sectorCode === 'string' && raw.sectorCode ? raw.sectorCode : null,
    market: typeof raw.market === 'string' && raw.market ? raw.market : null,
    listedDate: toDate(raw.listingDate),
    metricDataType: (raw.metricDataType as string | null) ?? null,
    departed: raw.departed === true
  }
}

// GET /stocks/{symbol}/profile（業務中台 2026-09-02 以 2330／8299 實測；欄位名與 NormalizedCompanyProfile 一致）。404＝兩個市場都
// 沒有這檔的公司資料，不記錄為錯誤。讀取失敗往上丟（不捏造董事長／
// 會計師／統編那類看起來像真的資料（以前真的這樣渲染過隨機值））；404 才回 null。
// 參數是路由上的 symbol ref（2026-09-14 起），不再要求先有一個已解析的 Stock 物件。
// 2026-09-19 起走本站的快取直通 /api/cached（server/api/cached），同路徑同形狀，伺服器快取 24 小時。
async function fetchProfile(symbol: string): Promise<Record<string, unknown> | null> {
  try {
    return await apiFetch<Record<string, unknown>>(`/stocks/${symbol}/profile`, { baseURL: BUSINESS_CACHED_BASE })
  } catch (error) {
    // 只有 404 是「沒有這檔」；其他失敗往上丟，交給全站讀取失敗彈窗（2026-10-11）。
    // 原本一律回 null，讀不到時每一個個股頁都說「找不到這檔股票」。
    if (classifyApiError(error).status === 404) return null
    devWarn('company-profile', `GET /api/cached/stocks/${symbol}/profile unavailable`, error)
    throw error
  }
}

export function useCompanyProfile(symbol: Ref<string | undefined>) {
  return useAsyncData<NormalizedCompanyProfile | null>(
    () => `company-profile-${symbol.value ?? 'none'}`,
    async () => {
      const current = symbol.value
      if (!current) return null
      const raw = await fetchProfile(current)
      if (raw) return hydrateCompanyProfile(raw)
      // 公司目錄沒有這家，再看是不是已經離開市場的（2026-12-23，日月光 2311）：名稱與市場從那份來，歷史頁照樣打得開，其他公司資料沒有。
      // 那份也讀不到就往上丟，不能說「找不到這檔股票」
      const left = (await fetchDepartedCompanies()).find(entry => entry.symbol === current)
      return left ? hydrateCompanyProfile({ companyFullName: left.companyName ?? current, companyName: left.companyName ?? current, market: left.market, departed: true }) : null
    },
    { watch: [symbol] }
  )
}

// 基本資料卡（指標速覽）與基本資料頁讀的欄位（2026-11-08，使用者確認的清單；設計頁 https://claude.ai/artifact/56HsmA1SowvPxnZ4vJzha4）。
// 只有這兩處讀，所以另成一份，不併進上面那份（那份會進每個個股頁的 SSR payload）。日期是 YYYY-MM-DD 字串，怎麼寫在 utils/company-profile.ts
export interface CompanyOfficer {
  role: 'chairman' | 'general_manager' | 'spokesperson' | 'deputy_spokesperson'
  // 法人董事沒寫代表人時是 null，只能顯示法人名稱
  name: string | null
  title: string | null
  isActing: boolean
  corporationName: string | null
}

export interface CompanyProfileDetail {
  companyFullName: string | null
  englishShortName: string | null
  sectorCode: string | null
  // sii 上市、otc 上櫃、rotc 興櫃
  market: string | null
  listingDate: string | null
  establishedDate: string | null
  taxId: string | null
  // 外國企業（KY）才有
  foreignRegistrationCountryName: string | null
  // 數據中台的一人一列（2026-11-08 跟業務中台對過的形狀：法人名稱、職稱、代理分開，一欄多人拆開）。業務中台 11-11 起必填（缺了回 502），
  // 舊的字串欄（chairman、generalManager…）2026-11-16 起不讀（詞彙檢核 X5，讀者先拿掉，上游再停）。[] 是真的沒有負責人；
  // role 是開放列舉，沒見過的值略過
  officers: CompanyOfficer[]
  paidInCapitalNtd: number | null
  // 普通股股數（2026-11-16 詞彙檢核 X4 前叫 issuedShares，值一直只有普通股；已發行股數另有其量，含特別股與庫藏股）
  numberOfOrdinaryShares: number | null
  numberOfPreferenceShares: number | null
  privatePlacementShares: number | null
  declaredDataTypeName: string | null
  auditingFirm: string | null
  auditor1: string | null
  auditor2: string | null
  // 有中文用中文，沒有才用 englishAddress（上櫃、興櫃的來源目前只有英文）
  address: string | null
  phone: string | null
  faxNumber: string | null
  // website 是兩所正規化的裸網域（tsmc.com，logo 服務也用），畫面上寫它；websiteUrl 是兩所驗過連得上的完整網址，連結用它，連不上是 null
  //（數據中台 2026-11-11：證交所、櫃買匯入時加 website_url，數據中台與業務中台照轉）
  website: string | null
  websiteUrl: string | null
  email: string | null
  stockTransferAgency: string | null
  transferAgencyPhone: string | null
  transferAgencyAddress: string | null
  generatedDate: string | null
  // 2026-11-24（數據中台 a917c22、業務中台轉，MOPS 公司基本資料）：主要經營業務（一段原文）、股利發放頻率（annual／semiannual／quarterly，
  // 中文在 DIVIDEND_FREQUENCY_TEXT）、當期的股東會（日期與 regular 常會／extraordinary 臨時會；興櫃沒有）
  mainBusiness: string | null
  dividendFrequency: string | null
  shareholderMeeting: { meetingDate: string; meetingType: string | null } | null
}

const OFFICER_ROLES = new Set<string>(['chairman', 'general_manager', 'spokesperson', 'deputy_spokesperson'])
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

// 股東會只認有日期的物件（上游沒有是 null）
function meetingOf(value: unknown): CompanyProfileDetail['shareholderMeeting'] {
  const meeting = value && typeof value === 'object' ? value as Record<string, unknown> : null
  const date = text(meeting?.meetingDate)
  return date ? { meetingDate: date, meetingType: text(meeting?.meetingType) } : null
}

function hydrateCompanyProfileDetail(raw: Record<string, unknown>): CompanyProfileDetail {
  const officers = (Array.isArray(raw.officers) ? raw.officers as Record<string, unknown>[] : []).flatMap(item => (item && OFFICER_ROLES.has(item.role as string) && (text(item.name) || text(item.corporationName))
    ? [{ role: item.role as CompanyOfficer['role'], name: text(item.name), title: text(item.title), isActing: item.isActing === true, corporationName: text(item.corporationName) }]
    : []))
  return {
    companyFullName: text(raw.companyFullName),
    englishShortName: text(raw.englishShortName),
    sectorCode: text(raw.sectorCode),
    market: text(raw.market),
    listingDate: text(raw.listingDate),
    establishedDate: text(raw.establishedDate),
    taxId: text(raw.taxId),
    foreignRegistrationCountryName: text(raw.foreignRegistrationCountryName),
    officers,
    paidInCapitalNtd: count(raw.paidInCapitalNtd),
    numberOfOrdinaryShares: count(raw.numberOfOrdinaryShares),
    numberOfPreferenceShares: count(raw.numberOfPreferenceShares),
    privatePlacementShares: count(raw.privatePlacementShares),
    declaredDataTypeName: text(raw.declaredDataTypeName),
    auditingFirm: text(raw.auditingFirm),
    auditor1: text(raw.auditor1),
    auditor2: text(raw.auditor2),
    address: text(raw.address) ?? text(raw.englishAddress),
    phone: text(raw.phone),
    faxNumber: text(raw.faxNumber),
    website: text(raw.website),
    websiteUrl: text(raw.websiteUrl),
    email: text(raw.email),
    stockTransferAgency: text(raw.stockTransferAgency),
    transferAgencyPhone: text(raw.transferAgencyPhone),
    transferAgencyAddress: text(raw.transferAgencyAddress),
    generatedDate: text(raw.generatedDate),
    mainBusiness: text(raw.mainBusiness),
    dividendFrequency: text(raw.dividendFrequency),
    shareholderMeeting: meetingOf(raw.shareholderMeeting)
  }
}

// enabled：指標速覽只有釘了基本資料卡才讀（沒釘的人不多一支請求、payload 也不多帶這份）
export function useCompanyProfileDetail(symbol: Ref<string | undefined>, enabled: () => boolean = () => true) {
  const result = useAsyncData<CompanyProfileDetail | null>(
    // 沒讀的（-off）另成一把鍵（2026-12-28）：伺服器照 cookie 沒釘、瀏覽器換回預設有釘時，payload 裡那個「沒去讀」的 null 會被當成查完是 404，
    // 卡片就寫「目前沒有這家公司的基本資料」
    () => `company-profile-detail-${symbol.value ?? 'none'}${enabled() ? '' : '-off'}`,
    async () => {
      const current = symbol.value
      if (!current || !enabled()) return null
      const raw = await fetchProfile(current)
      return raw && hydrateCompanyProfileDetail(raw)
    },
    { watch: [symbol] }
  )
  watchLoadFailure(() => `company-profile-detail:${symbol.value}`, () => result.error.value, result.refresh)
  return result
}
