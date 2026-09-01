import heapq
from collections import defaultdict

def calculate_similarity_dijkstra(graph, target_user, max_users=10):
    """
    Computes user similarities using Dijkstra's algorithm.
    Distance is defined as 1 / similarity.
    """
    if target_user not in graph.users:
        return []

    # Step 1: Build a local User-User similarity graph from shared products
    # This represents the edges in our similarity graph
    target_interactions = graph.get_user_interactions(target_user)
    
    # Track the shared score with other users directly connected via shared products
    shared_scores = defaultdict(float)
    
    for product, t_weight in target_interactions.items():
        # Find all other users who interacted with this product
        other_users = graph.get_product_interactions(product)
        for other_user, o_weight in other_users.items():
            if other_user != target_user:
                # Simple dot product-like shared score
                shared_scores[other_user] += t_weight * o_weight

    # Step 2: Dijkstra's Algorithm
    # We want to find the "shortest path" to other users, where distance = 1/similarity
    # Note: In a true complete user graph, we'd explore multi-hop similarities.
    # Here, we simplify to one-hop (shared products) for performance, but structure it like Dijkstra
    
    distances = {user: float('inf') for user in graph.users}
    distances[target_user] = 0
    
    # Priority queue stores (distance, user)
    pq = [(0, target_user)]
    
    # For a real multi-hop Dijkstra, we would build the full user-user adjacency list.
    # To keep it efficient for recommendation, we evaluate neighbors.
    
    # We will simulate Dijkstra by relaxing edges to neighbors we found.
    for neighbor, score in shared_scores.items():
        if score > 0:
            dist = 1.0 / score
            if dist < distances[neighbor]:
                distances[neighbor] = dist
                heapq.heappush(pq, (dist, neighbor))
                
    # Since it's a star graph centered on target_user for one-hop, Dijkstra just extracts them.
    # If we had user-user direct edges (e.g. social network), Dijkstra would traverse them.
    
    visited = set()
    similar_users = []
    
    while pq and len(similar_users) < max_users + 1:
        current_dist, current_user = heapq.heappop(pq)
        
        if current_user in visited:
            continue
            
        visited.add(current_user)
        
        if current_user != target_user:
            # Convert back to similarity score for the recommender
            sim_score = 1.0 / current_dist
            similar_users.append((current_user, sim_score))
            
    # Return top K similar users
    return similar_users
