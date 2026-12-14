/**
 * @file dashboard.ts
 * @description RentFlow Dashboard Type Definitions.
 * No mock data or hardcoded records.
 * All dashboard data must come from the NestJS API.
 */

// ============================================
// 1. DASHBOARD STATISTICS
// ============================================

export interface DashboardStats {
  income: number;
  targetIncome: number;
  expenses: number;
  overdue: number;
  netProfit: number;
  profitMargin: number;
  occupancyRate: number;
  totalProperties: number;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  maintenanceUnits: number;
  growthRate: number;
  avgRentPerUnit: number;
  annualRunRate: number;
  securityDepositsHeld: number;
}

// ============================================
// 2. RENT ANALYTICS
// ============================================

export interface RentChartItem {
  month: string;
  paid: number;
  expected: number;
  expenses: number;
  net: number;
}

// ============================================
// 3. EXPENSE CATEGORIES
// ============================================

export interface ExpenseCategory {
  name: string;
  amount: number;
  percentage: number;
  color?: string;
}

// ============================================
// 4. PROPERTY PORTFOLIO
// ============================================

export interface PropertyPortfolio {
  id: string;
  name: string;
  location: string;
  type: string;
  units: number;
  occupied: number;
  occupancy: number;
  monthlyRevenue: number;
  status: string;
  rating?: number;
  image?: string;
  tags?: string[];
}

// ============================================
// 5. DASHBOARD TASKS
// ============================================

export interface DashboardTask {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority?: string;
  dueDate?: string;
}

// ============================================
// 6. RECENT RENT TRANSACTIONS
// ============================================

export interface RecentTransaction {
  id: string;
  tenant: string;
  property: string;
  unit: string;
  amount: number;
  date: string;
  method: string;
  status: string;
}

// ============================================
// 7. MAINTENANCE REQUESTS
// ============================================

export interface MaintenanceRequest {
  id: string;
  issue: string;
  property: string;
  unit: string;
  tenant: string;
  priority: string;
  status: string;
  assignedTo: string;
  reportedAt: string;
  costEstimate?: string;
}

// ============================================
// 8. UPCOMING LEASE EXPIRATIONS
// ============================================

export interface UpcomingLeaseExpiration {
  id: string;
  tenant: string;
  property: string;
  unit: string;
  expiryDate: string;
  daysLeft: number;
  currentRent: number;
  status: string;
}

// ============================================
// 9. LIVE ACTIVITY FEED
// ============================================

export interface LiveActivity {
  id: string;
  type: string;
  title: string;
  description: string;
  timestamp: string;
  badge: string;
}

// ============================================
// 10. COMPLETE DASHBOARD RESPONSE
// ============================================

export interface DashboardData {
  stats: DashboardStats;
  rentChart: RentChartItem[];
  expenseCategories: ExpenseCategory[];
  propertyPortfolios: PropertyPortfolio[];
  tasks: DashboardTask[];
  recentTransactions: RecentTransaction[];
  maintenanceRequests: MaintenanceRequest[];
  upcomingLeaseExpirations: UpcomingLeaseExpiration[];
  liveActivityFeed: LiveActivity[];
}
