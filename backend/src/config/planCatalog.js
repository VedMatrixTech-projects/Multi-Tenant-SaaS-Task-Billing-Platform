export const plans = [
  { id: "FREE", name: "Free", monthlyPrice: 0, yearlyPrice: 0, maxMembers: 3, maxProjects: 2, features: ["Basic task management", "Up to 3 team members", "Up to 2 projects"] },
  { id: "STARTER", name: "Starter", monthlyPrice: 999, yearlyPrice: 9990, maxMembers: 15, maxProjects: 20, features: ["Everything in Free", "Up to 15 team members", "Up to 20 projects", "Email support"] },
  { id: "PRO", name: "Pro", monthlyPrice: 2499, yearlyPrice: 24990, maxMembers: 100, maxProjects: 100, features: ["Everything in Starter", "Up to 100 team members", "Up to 100 projects", "Priority support"] }
];
export const getPlan = (id) => plans.find((plan) => plan.id === id) || plans[0];
