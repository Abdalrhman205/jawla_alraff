export type Role = 'rep' | 'supervisor' | 'manager' | 'general_manager'
export type Status = 'draft' | 'submitted' | 'returned' | 'approved' | 'raised' | 'seen'

export interface Me {
  id: number
  name: string
  username: string
  phone: string | null
  role: Role
  role_label: string
  manager: { id: number; name: string; phone: string | null } | null
  unread_notifications: number
}

export interface Product { id: number; code: string; name: string; packing: string | null; image_path: string | null; is_active?: boolean; image_needs_review?: boolean; category_id?: number }
export interface Category { id: number; name: string; products: Product[] }
export interface Company { id: number; code: string; name: string; categories: Category[] }
export interface Store { id: number; name: string; market: string | null; contact_name: string | null; phone: string | null; latitude: number | null; longitude: number | null }
export interface LastItem { product_id: number; is_available: boolean; box_qty: number | null; carton_qty: number | null }
export interface VisitStub { id: string; visited_on: string; status: Status }

export interface Assignment {
  assignment_id: number
  store: Store
  company: { id: number; code: string; name: string }
  weekdays: number[]
  due_today: boolean
  monthly_target: number
  sent_this_month: number
  last_visit: { id: string; visited_on: string; items: LastItem[] } | null
  today: VisitStub[]
}

export interface VisitRow extends VisitStub {
  store_id: number
  company_id: number
  items_count: number
  store: { id: number; name: string; market: string | null }
  company: { id: number; name: string }
  rep?: { id: number; name: string }
  supervisor?: { id: number; name: string }
  submitted_at?: string | null
  photos_count?: number
  missing_count?: number
}

export interface Page<T> { data: T[]; current_page: number; last_page: number; total: number }

/** What a supervisor works with. */
export interface Rep { id: number; name: string; phone: string | null }
export interface Overview { waiting: number; unassigned_stores: number; reps: (Rep & { planned: number; done: number; sent: number; last_sent_at: string | null })[] }
export interface StoreAssignment { id: number; rep_id: number; company_id: number; weekdays: number[]; monthly_target: number; rep: { id: number; name: string }; company: { id: number; name: string } }
export interface ManagedStore extends Store { is_active: boolean; assignments: StoreAssignment[] }
export interface Expiring {
  product: Product
  store: { id: number; name: string; market: string | null }
  rep: { id: number; name: string }
  visit_id: string
  visited_on: string
  box_qty: number | null
  carton_qty: number | null
  expires_on: string
  is_expired: boolean
  photo_ids: string[]
}

export interface Visit extends VisitStub {
  store_id: number
  company_id: number
  phone: string | null
  submitted_at: string | null
  latitude?: number | null
  longitude?: number | null
  store: Store
  company: { id: number; code: string; name: string }
  rep: { id: number; name: string; phone?: string | null }
  supervisor: { id: number; name: string }
  items: (LastItem & { expires_on: string | null; note: string | null; product: Product })[]
  photos: { id: string; product_id: number | null }[]
  status_changes: { id: number; from_status: Status; to_status: Status; note: string | null; created_at: string; user: { id: number; name: string } }[]
}

export interface Week {
  from: string
  visits: (VisitStub & { store_id: number; company_id: number; counted: number; missing: number; near: number; boxes: number; cartons: number })[]
  missing: { product: Product; stores: string[] }[]
  near: { product: Product; store: string; expires_on: string; box_qty: number | null; carton_qty: number | null }[]
}

export interface Notice { id: string; data: { message: string; note: string | null; visit_id: string | null; status: Status | null }; read_at: string | null; created_at: string }

/** An account as management sees it. */
export interface User { id: number; name: string; username: string; phone: string | null; role: Role; role_label: string; manager_id: number | null; manager: { id: number; name: string } | null; is_active: boolean }

/** One month of the teams a manager is responsible for. */
export interface Month {
  month: string
  visits: { required: number; done: number; sent: number }
  shelf: { counted: number; missing: number; near: number }
  days: { date: string; sent: number }[]
  waiting: number
  teams: { supervisor: { id: number; name: string } | null; required: number; done: number; sent: number; reps: (Rep & { required: number; done: number; sent: number; today: { planned: number; done: number; sent: number; last_sent_at: string | null } })[] }[]
  missing: { product: Product; missing: number; checked: number }[]
  behind: { store: { id: number; name: string; market: string | null }; company: { id: number; name: string }; rep: { id: number; name: string }; sent: number; required: number; last_visited_on: string | null }[]
  behind_count: number
  expiring: number
  expired: number
}

/** One counted item in a draft. `available: null` means photographed or noted but not marked yet. */
export interface Count { available: boolean | null; box: string; carton: string; expires: string; note: string }

export interface Draft {
  id: string
  userId: number
  storeId: number
  companyId: number
  visitedOn: string
  phone: string
  items: Record<number, Count>
  returnReason: string | null
  /** Where the rep was when pressing send, if the phone knew. */
  latitude?: number | null
  longitude?: number | null
  /** The supervisor has had it before, so it is already counted and cannot be deleted. */
  sentBefore: 0 | 1
  /** Changed since the server last had it. */
  dirty: 0 | 1
  /** The rep pressed send; waits here until the server confirms. */
  submit: 0 | 1
  discard: 0 | 1
  /** Why the server refused it. Cleared by the next edit. */
  error: string | null
  updatedAt: number
}

export interface Photo { id: string; visitId: string; productId: number; blob: Blob | null; uploaded: 0 | 1; removed: 0 | 1 }
