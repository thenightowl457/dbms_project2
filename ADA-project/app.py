import streamlit as st
import pandas as pd
import networkx as nx
import matplotlib.pyplot as plt
import datetime

from src.graph import BipartiteGraph
from src.similarity import calculate_similarity_dijkstra
from src.recommender import recommend_greedy, recommend_knapsack
from src.utils import load_data, get_sample_retail_rocket, get_sample_amazon, get_custom_ecommerce

st.set_page_config(page_title="Recommendation Engine Pipeline", layout="wide")

# Theme Toggle
theme_mode = st.sidebar.radio("UI Theme", ["Dark Mode", "Light Mode"])

if theme_mode == "Dark Mode":
    css = """
    <style>
        :root {
            --primary: #3b82f6;
            --background: #111827;
            --card-bg: #1f2937;
            --text: #f9fafb;
            --border: #374151;
        }
    """
else:
    css = """
    <style>
        :root {
            --primary: #2563eb;
            --background: #f3f4f6;
            --card-bg: #ffffff;
            --text: #111827;
            --border: #e5e7eb;
        }
    """

css += """
        .stApp {
            background-color: var(--background);
            color: var(--text);
        }
        
        /* Sharp edges, minimalist containers */
        div[data-testid="stVerticalBlock"] div[data-testid="stVerticalBlock"] {
            background-color: var(--card-bg);
            border-radius: 0px;
            padding: 24px;
            border: 1px solid var(--border);
            box-shadow: none;
        }
        
        h1, h2, h3, h4, h5, h6, p, label {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif !important;
            color: var(--text) !important;
        }
        
        h1, h2, h3, h4, h5, h6 {
            font-weight: 500;
            letter-spacing: -0.02em;
        }
        
        /* Sharp, flat buttons */
        .stButton>button {
            background-color: transparent;
            color: var(--primary);
            border-radius: 0px;
            border: 1px solid var(--primary);
            transition: none;
            text-transform: uppercase;
            font-size: 0.85rem;
            letter-spacing: 0.05em;
            font-weight: 600;
        }
        
        .stButton>button:hover {
            background-color: var(--primary);
            color: #ffffff;
            border-radius: 0px;
        }
    </style>
"""
st.markdown(css, unsafe_allow_html=True)

st.title("Recommendation Engine Pipeline")
st.markdown("Graph-based collaborative filtering using Dijkstra's Shortest Path and Greedy Selection.")

# Initialize session state variables
if 'df' not in st.session_state:
    st.session_state.df = None
if 'graph' not in st.session_state:
    st.session_state.graph = None

# TABS
tab1, tab2, tab3, tab4 = st.tabs(["Data Ingestion", "Configuration", "Recommendation Engine", "Graph Visualization"])

with tab1:
    st.subheader("Data Ingestion")
    
    uploaded_file = st.file_uploader("Upload interactions dataset (CSV)", type=["csv"])
    if uploaded_file is not None:
        st.session_state.df = pd.read_csv(uploaded_file)
        st.success("File uploaded successfully.")
        
    st.markdown("---")
    st.markdown("#### Load Reference Datasets")
    col1, col2, col3 = st.columns(3)
    
    if col1.button("Load RetailRocket Format"):
        st.session_state.df = get_sample_retail_rocket()
        st.success("RetailRocket dataset loaded.")
        
    if col2.button("Load Amazon Reviews Format"):
        st.session_state.df = get_sample_amazon()
        st.success("Amazon Reviews dataset loaded.")
        
    if col3.button("Load Custom E-commerce"):
        st.session_state.df = get_custom_ecommerce() 
        st.success("Custom E-commerce dataset loaded.")

    if st.session_state.df is not None:
        st.dataframe(st.session_state.df.head(10), use_container_width=True)

with tab2:
    st.subheader("Graph Configuration")
    if st.session_state.df is not None:
        cols = st.session_state.df.columns.tolist()
        
        # Auto-detect defaults
        def_user = cols[0]
        def_prod = cols[1] if len(cols) > 1 else cols[0]
        def_event = cols[2] if len(cols) > 2 else cols[0]
        
        col1, col2, col3 = st.columns(3)
        user_col = col1.selectbox("User Identifier Column", cols, index=cols.index(def_user))
        prod_col = col2.selectbox("Product Identifier Column", cols, index=cols.index(def_prod))
        event_col = col3.selectbox("Interaction Type Column", cols, index=cols.index(def_event))
        
        st.markdown("#### Interaction Weights")
        st.write("Assign relative weights to interaction types to model user preferences.")
        
        unique_events = st.session_state.df[event_col].unique()
        weight_map = {}
        
        e_cols = st.columns(min(len(unique_events), 4))
        for i, event in enumerate(unique_events[:4]):
            def_w = 1
            if 'cart' in str(event).lower(): def_w = 2
            elif 'transaction' in str(event).lower() or 'buy' in str(event).lower(): def_w = 3
            elif isinstance(event, (int, float)): def_w = int(event)
                
            weight_map[event] = e_cols[i%4].number_input(f"Weight: {event}", value=def_w)
            
        if st.button("Construct Bipartite Graph"):
            with st.spinner("Processing nodes and edges..."):
                time_col = None
                for c in cols:
                    if 'time' in c.lower() or 'date' in c.lower():
                        time_col = c
                        break
                        
                st.session_state.graph = load_data(
                    st.session_state.df, 
                    user_col, 
                    prod_col, 
                    event_col, 
                    weight_map,
                    time_col
                )
            st.success(f"Graph constructed successfully. | V(Users): {len(st.session_state.graph.users)} | V(Products): {len(st.session_state.graph.products)}")
    else:
        st.info("No data available. Please load a dataset in the Data Ingestion tab.")

with tab3:
    st.subheader("Recommendation Engine")
    if st.session_state.graph is not None:
        graph = st.session_state.graph
        users = graph.get_all_users()
        
        if users:
            col1, col2, col3 = st.columns(3)
            target_user = col1.selectbox("Target User", users)
            top_k = col2.slider("Recommendations (K)", min_value=1, max_value=10, value=4)
            algo = col3.radio("Selection Algorithm", ["Greedy Selection", "0/1 Knapsack Optimization"])
            
            if st.button("Execute Engine"):
                with st.spinner("Calculating Dijkstra shortest paths for user similarity..."):
                    sim_users = calculate_similarity_dijkstra(graph, target_user, max_users=10)
                
                if not sim_users:
                    st.warning("Insufficient network data to determine similarity for the target user.")
                else:
                    st.markdown("#### Similar Users (Dijkstra Proximity)")
                    sim_df = pd.DataFrame(sim_users, columns=['User', 'Proximity Score'])
                    st.bar_chart(sim_df.set_index('User'))
                    
                    st.markdown(f"#### Ranked Recommendations ({algo})")
                    
                    if algo == "Greedy Selection":
                        recs = recommend_greedy(graph, target_user, sim_users, top_k=top_k)
                    else:
                        recs = recommend_knapsack(graph, target_user, sim_users, max_display_weight=100)
                        
                    if recs:
                        for idx, (prod, score) in enumerate(recs):
                            st.markdown(f"**{idx+1}. Product ID: {prod}**  | Relevance Score: {score:.4f}")
                    else:
                        st.info("No candidate products available for recommendation.")
    else:
        st.info("Graph not initialized. Please construct the graph in the Configuration tab.")

with tab4:
    st.subheader("Network Topology Visualization")
    if st.session_state.graph is not None:
        graph = st.session_state.graph
        
        max_nodes_per_set = 15
        users = list(graph.users)[:max_nodes_per_set]
        products = list(graph.products)[:max_nodes_per_set]
        
        G = nx.Graph()
        
        G.add_nodes_from(users, bipartite=0)
        G.add_nodes_from(products, bipartite=1)
        
        for u in users:
            interactions = graph.get_user_interactions(u)
            for p, weight in interactions.items():
                if p in products:
                    G.add_edge(u, p, weight=weight)
                    
        fig, ax = plt.subplots(figsize=(10, 6))
        fig.patch.set_facecolor('#111827')
        ax.set_facecolor('#111827')
        
        pos = nx.bipartite_layout(G, users)
        
        nx.draw_networkx_nodes(G, pos, nodelist=users, node_color='#3b82f6', node_size=400, node_shape='s', ax=ax, edgecolors='none')
        nx.draw_networkx_nodes(G, pos, nodelist=products, node_color='#10b981', node_size=400, node_shape='s', ax=ax, edgecolors='none')
        
        edges = G.edges(data=True)
        weights = [data['weight'] for u, v, data in edges]
        if weights:
            max_w = max(weights)
            norm_weights = [ (w/max_w)*2 for w in weights ]
        else:
            norm_weights = 1
            
        nx.draw_networkx_edges(G, pos, width=norm_weights, alpha=0.3, edge_color='#6b7280', ax=ax)
        
        nx.draw_networkx_labels(G, pos, font_size=9, font_color='white', font_family='sans-serif', ax=ax)
        
        plt.axis('off')
        st.pyplot(fig)
        
        st.markdown("<br><p style='text-align: center; color: #6b7280; font-size: 0.85rem;'>Note: Rendering restricted to a maximum of 15 nodes per partition to maintain performance.</p>", unsafe_allow_html=True)
    else:
        st.info("Graph not initialized. Please construct the graph in the Configuration tab.")
