import pandas as pd
import datetime
import random

def load_data(df, user_col, product_col, event_col, weight_map, time_col=None):
    from src.graph import BipartiteGraph
    
    graph = BipartiteGraph()
    current_time = datetime.datetime.now()
    
    for _, row in df.iterrows():
        user = str(row[user_col])
        product = str(row[product_col])
        event = str(row[event_col])
        
        weight = weight_map.get(event, 1)
        
        timestamp = None
        if time_col and time_col in df.columns:
            try:
                timestamp = pd.to_datetime(row[time_col])
            except:
                pass
                
        graph.add_interaction(user, product, weight, timestamp, current_time)
        
    return graph

def get_sample_retail_rocket():
    data = {
        'Visitor': ['Alice', 'Alice', 'Alice', 'Bob', 'Bob', 'Charlie', 'Charlie', 'Dave'],
        'Item': ['Wireless Mouse', 'Mechanical Keyboard', 'Laptop Stand', 'Wireless Mouse', 'Monitor', 'Mechanical Keyboard', 'Desk Mat', 'Wireless Mouse'],
        'Event': ['view', 'addtocart', 'transaction', 'view', 'view', 'transaction', 'view', 'addtocart'],
        'Timestamp': pd.date_range(start='1/1/2026', periods=8, freq='D')
    }
    return pd.DataFrame(data)

def get_sample_amazon():
    data = {
        'Customer': ['Emma', 'Emma', 'Liam', 'Liam', 'Olivia', 'Olivia', 'Noah'],
        'Product': ['Bluetooth Headphones', 'Smartwatch', 'Bluetooth Headphones', 'Fitness Tracker', 'Smartwatch', 'Running Shoes', 'Bluetooth Headphones'],
        'Rating': [5, 4, 3, 5, 5, 2, 4],
    }
    return pd.DataFrame(data)

def get_custom_ecommerce():
    """Generates a rich, synthetic ecommerce dataset with clear patterns for testing."""
    random.seed(42)
    users = ['Alice', 'Bob', 'Charlie', 'Diana', 'Ethan', 'Fiona', 'George', 'Hannah', 'Ian', 'Julia',
             'Kevin', 'Luna', 'Mason', 'Nora', 'Owen', 'Piper', 'Quinn', 'Riley', 'Sam', 'Tara']
    
    # Categorized products to create clusters of interests
    electronics = ['Smartphone', 'Laptop', 'Tablet', 'Smartwatch', 'Wireless Earbuds', 
                   'Monitor', 'Mechanical Keyboard', 'Gaming Mouse', 'Webcam', 'Power Bank']
    clothing = ['T-Shirt', 'Jeans', 'Jacket', 'Sneakers', 'Socks', 
                'Sweater', 'Dress', 'Scarf', 'Beanie', 'Sunglasses']
    books = ['Sci-Fi Novel', 'Cookbook', 'Biography', 'Fantasy Series', 'History Book', 
             'Mystery Thriller', 'Self-Help', 'Poetry Collection', 'Travel Guide', 'Graphic Novel']
    
    events = ['view'] * 60 + ['addtocart'] * 30 + ['purchase'] * 10
    
    data = []
    
    # Assign each user a main interest to create clear similar users
    for user in users:
        primary_interest = random.choice([electronics, clothing, books])
        
        # 10 to 30 interactions per user
        num_interactions = random.randint(10, 30)
        
        for _ in range(num_interactions):
            # 80% chance to pick from primary interest, 20% random
            if random.random() < 0.8:
                product = random.choice(primary_interest)
            else:
                product = random.choice(electronics + clothing + books)
                
            event = random.choice(events)
            
            # Generate timestamps over the last 90 days to test temporal decay
            days_ago = random.randint(0, 90)
            timestamp = datetime.datetime.now() - datetime.timedelta(days=days_ago)
            
            data.append({
                'User': user,
                'Product': product,
                'Action': event,
                'Timestamp': timestamp.strftime('%Y-%m-%d %H:%M:%S')
            })
            
    return pd.DataFrame(data)
