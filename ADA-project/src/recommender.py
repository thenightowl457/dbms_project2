def recommend_greedy(graph, target_user, similar_users, top_k=5):
    """
    Greedy Top-K product selection based on similar users' interactions.
    """
    if not similar_users:
        return []
        
    target_interactions = graph.get_user_interactions(target_user)
    candidate_scores = {}
    
    # Collect candidates from similar users
    for sim_user, sim_score in similar_users:
        sim_user_interactions = graph.get_user_interactions(sim_user)
        
        for product, interaction_weight in sim_user_interactions.items():
            # Don't recommend products the target user has already interacted with
            if product not in target_interactions:
                if product not in candidate_scores:
                    candidate_scores[product] = 0
                
                # Score = User Similarity * Interaction Weight
                candidate_scores[product] += sim_score * interaction_weight
                
    # Greedy step: Sort candidates by score descending
    sorted_candidates = sorted(candidate_scores.items(), key=lambda x: x[1], reverse=True)
    
    # Return Top-K
    return sorted_candidates[:top_k]


def recommend_knapsack(graph, target_user, similar_users, max_display_weight=100, product_costs=None):
    """
    0/1 Knapsack optimization for selecting products under a display constraint.
    If product_costs is not provided, assumes random costs for demo purposes.
    """
    if not similar_users:
        return []
        
    target_interactions = graph.get_user_interactions(target_user)
    candidate_scores = {}
    
    # Collect candidates (same as Greedy)
    for sim_user, sim_score in similar_users:
        sim_user_interactions = graph.get_user_interactions(sim_user)
        for product, interaction_weight in sim_user_interactions.items():
            if product not in target_interactions:
                if product not in candidate_scores:
                    candidate_scores[product] = 0
                candidate_scores[product] += sim_score * interaction_weight
                
    if not candidate_scores:
        return []
        
    # Prepare items for knapsack
    items = list(candidate_scores.items()) # [(product_id, value)]
    n = len(items)
    
    # Assign costs (display weights)
    # In a real app, costs would be passed in. Here we default to 20 for everything if none provided.
    costs = []
    for product, val in items:
        cost = product_costs.get(product, 20) if product_costs else 20
        costs.append(cost)
        
    values = [val for _, val in items]
    
    # Initialize DP table
    # dp[i][w] = max value using first i items and weight limit w
    W = int(max_display_weight)
    dp = [[0.0 for _ in range(W + 1)] for _ in range(n + 1)]
    
    # Build table in bottom-up manner
    for i in range(1, n + 1):
        cost = int(costs[i-1])
        val = values[i-1]
        for w in range(1, W + 1):
            if cost <= w:
                dp[i][w] = max(dp[i-1][w], dp[i-1][w-cost] + val)
            else:
                dp[i][w] = dp[i-1][w]
                
    # Backtrack to find selected items
    selected_products = []
    w = W
    for i in range(n, 0, -1):
        if dp[i][w] != dp[i-1][w]:
            selected_products.append((items[i-1][0], items[i-1][1]))
            w -= int(costs[i-1])
            
    # Sort selected products by value for display
    selected_products.sort(key=lambda x: x[1], reverse=True)
    return selected_products
