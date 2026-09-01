from collections import defaultdict
import datetime

class BipartiteGraph:
    def __init__(self):
        # Using a dictionary of dictionaries to represent adjacency lists
        # self.graph[user][product] = interaction_weight
        self.users = set()
        self.products = set()
        self.graph = defaultdict(dict)
        self.product_graph = defaultdict(dict) # To quickly lookup users for a product
        
    def add_interaction(self, user, product, base_weight, timestamp=None, current_time=None):
        """
        Adds an interaction edge between a user and a product with temporal decay.
        """
        self.users.add(user)
        self.products.add(product)
        
        weight = float(base_weight)
        
        # Apply temporal decay if timestamps are provided
        if timestamp and current_time:
            # Calculate days difference
            try:

                days_diff = max(0, (current_time - timestamp).days)

                # Decay factor: decays by half every 30 days
                decay_factor = 0.5 ** (days_diff / 30.0)
                weight *= decay_factor
                
            except Exception:
                pass # If timestamp parsing fails, skip decay
        
        # Accumulate weight if there are multiple interactions (e.g. view then buy)
        if product in self.graph[user]:
            self.graph[user][product] += weight
            self.product_graph[product][user] += weight
        else:
            self.graph[user][product] = weight
            self.product_graph[product][user] = weight
            
    def get_user_interactions(self, user):
        return self.graph.get(user, {})
        
    def get_product_interactions(self, product):
        return self.product_graph.get(product, {})
        
    def get_all_users(self):
        return list(self.users)
        
    def get_all_products(self):
        return list(self.products)
