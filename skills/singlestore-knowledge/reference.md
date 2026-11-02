# SingleStore knowledge reference

Reference for the **`singlestore-knowledge`** plugin skill: **fundamentals** (architecture, sharding, table types, keys, indexes) and **query tuning** (profiles, skew, hints, engine variables). For user-specific advice, combine with live schema via **`singlestore-explore`** / MCP; follow plugin **guardrails** on writes and destructive DDL.

| Section | Use for |
| --- | --- |
| *Physical Database Design …* through *Column Group Indexes* | Basic SingleStore knowledge and DDL design |
| *Query Tuning Guidelines* onward | Slow queries, plans, and optimization |
| *General Information …* | MySQL compatibility, DDL tips, unsupported commands |

---

# Physical Database Design Tuning Guidelines

## Overview of SingleStore System Architecture

SingleStore is a scale-out, shared-nothing database management system that can run on multiple hardware servers combined together into a single system. It can support both transactional and analytical use cases on the same system at the same time. It supports multi-version concurrency control so readers and writers don't block each other.

There are two kinds of nodes in a SingleStore cluster, aggregator nodes and leaf nodes.

On SingleStore Helios and on self-managed installations, that deployment is a cluster.

Clients connect to aggregator nodes to run queries.

Data is horizontally partitioned across leaf nodes. 

There can be more than one aggregator node. One aggregator node is designated as the master aggregator. The other aggregator nodes, if any, are called child aggregators. The master aggregator runs DDL operations. Regular queries and updates can be run on child aggregators. Child aggregators can run DDL operations by forwarding them to the master aggregator internally, giving the appearance that child aggregators can run DDL.

### Partitioning and Shard Keys

When you create a database in SingleStore, the database has a fixed number of partitions. The number of partitions is decided automatically, although you can, as an option, specify the number of partitions in the CREATE DATABASE command.

SingleStore tables are horizontally partitioned across the partitions based on a hash function applied to the SHARD KEY. The shard key may have one or more columns in it. Both rowstore and columnstore tables can have shard keys. Reference tables do not.

If you do not specify a shard key, and the table has a primary key specified, then the primary key will also be used as the shard key.

If you do not specify a shard key, and the table has no primary key specified, then the table is called "keyless sharded" and the system assigns each row to a partition at random.

Each partition lives on one leaf node, and has a replica on a second leaf node for high availability (HA).

Partitioning is used during query processing to speed up certain operations. These include:

Local group-by operations: If the group-by columns of a query contain the shard key of the table then group-by/aggregate queries can be run locally on one leaf node. The global query result can be formed by the aggregator by concatenating the results from each leaf node and outputting the resulting set of rows.

Local DISTINCT operations: Similar to local group-by, DISTINCT and DISTINCT COUNT operations can be done locally to leaf nodes if the DISTINCT key specified contains the shard key as a subset of the columns in the key.

Collocated joins: If two tables in the same database are joined, and both tables are sharded on their join columns, then the rows of the table on each leaf node can be joined pairwise, and the final result of the join can be formed by the aggregator by concatenating the partial results for each leaf node.

Collocated joins are not possible when the tables being joined are in different databases. They can only be done among tables in the same database.

The number of partitions in a table should typically range from one partition per leaf core to one partition for each four leaf cores. 

One partition per core gives a lot of opportunity to expand the cluster. Two partitions per core gives less. Four partitions per core give even less. Using fewer partitions can save disk space used for preallocating log files. 

Over the lifetime of a cluster, you may add or remove nodes from the cluster and run a rebalance operation to spread the partitions evenly across the leaf nodes of the cluster.

It's not a good idea to create too few partitions because then if you want to add a node and rebalance, you may end up with less than one partition per node, meaning that node won't be able to do useful work to speed up a query against a table.

It's best for each leaf node to have an equal number of partitions. 

Both rowstore and columnstore tables can be sharded.

If you need more than one shard key for a table, you can create a "projection" on the table.

## Table Types 

SingleStore has two physical table types, rowstores and columnstores.

### Rowstores

Rowstore tables in SingleStore are ideal for demanding operational and transactional workloads with high update and delete rates. They excel at:

1. Fast inserts and updates over both small and large numbers of rows  
2. Random seek performance for finding specific rows quickly  
3. Supporting multiple indexes for flexible query patterns

Rowstore treats each row as a unit, storing all fields together in the same physical location. This provides very fast performance when querying specific rows, making it great for transactional workloads where you frequently select, insert, update, and delete individual rows.

For applications doing many point lookups and small inserts/updates/deletes, rowstore performs much better than columnstore.

If you want a high-performance key-value store, you can use a rowstore to implement that, by using the key as the primary key of a table and having other columns of the table be the "value" to retrieve.

Rowstore indexes are in-memory skiplists, so they keep keys in sorted order, and can support fast key lookups and range filters. The KEY() notation (as commonly used in MySQL)  in CREATE TABLE statements, when used on a rowstore table, implicitly creates an index. Or, you can add an index with ALTER TABLE.

Rowstores are not the default table type because they tend to cost more money to use because all the data must be in RAM. And, although they are very fast for analytical queries, columnstores can be even better, up to 10 times or so faster than rowstores, for analytics. This is because columnstores compress data well and store data in a regular, array-like fashion internally, plus SingleStore supports vectorized query execution which means it takes less CPU time to run an analytical query.

Here's an example of creating a ROWSTORE table:

CREATE ROWSTORE TABLE products (  
     ProductId INT,  
     Color VARCHAR(10),  
     Price INT,  
     dt DATETIME,  
     KEY (Price),  
     SHARD KEY (ProductId)  
);

The keyword ROWSTORE between CREATE and TABLE indicates that the table is a rowstore.

### Columnstores

Columnstore (also known as Universal Storage) is the default table type in SingleStore. Here are the key characteristics and benefits:

Storage & Performance:

Stores data on disk/SSD rather than in memory  
Can handle larger datasets than available RAM  
Provides compression capabilities  
Uses efficient scanning and seeking via sub-segment access  
Supports row-level locking for concurrent updates  
Columnstore tables are particularly effective when your workload involves:

Sequential scanning of large numbers of rows (millions or >5% of table)  
Aggregation over a small number of columns (<10 columns)  
Analytical workloads requiring table scans  
Batch loading of data  
While columnstore can handle operational/transactional workloads with relatively frequent updates and deletes, rowstore may perform better for demanding transactional workloads with high update/delete rates.

Columnstore tables were made the default table type because they cost less money to use than rowstores, they are better for analytical queries, and they can still support certain OLTP-like needs such as support for unique keys and hash indexes for fast lookups. Columnstore tables in singlestore are seekable, which is not typical in the database industry.

Example of creating a columnstore table:

CREATE TABLE orderdetails (  
  orderNumber int(11) NOT NULL,  
  productCode varchar(15) NOT NULL,  
  quantityOrdered int(11),  
  priceEach decimal(10,2),  
  orderLineNumber smallint(6),  
  KEY (orderNumber,productCode),  
  SHARD KEY __SHARDKEY (orderNumber),  
  SORT KEY __UNORDERED ()  
);

The columnstore table can include:

Metadata-only unenforced unique keys  
Single-column and multi-column hash keys (which optionally can be UNIQUE or PRIMARY)  
FULLTEXT key  
One sort key per table (except that you can use CREATE PROJECTION to create secondary sort and shard keys).

#### Segments 

Columnstore tables are broken up into chunks called segments.  
The default segment size in SingleStore is controlled by the global variable columnstore_segment_rows which has a default value of 1024000 rows per segment.

For each column, for each segment, the minimum and maximum values for that column are kept in metadata. This allows "segment elimination" to be done during query processing to make certain filters faster. E.g. if there is a range filter like 

t.x BETWEEN constant1 and constant2

then if the minimum and maximum values of a segment are not between constant1 and constant2, the whole segment can be skipped during a scan.

## Reference Tables

Reference tables are special tables that are not sharded. Instead, there is a separate copy (replica) of a reference table on every node in a cluster, including both aggregator nodes and leaf nodes.

Reference tables are useful in several key scenarios:

For small tables that don't need distribution - they are replicated to every node in the cluster.

For dimension tables in data warehouse schemas, particularly when using columnstore for star-join queries with non-intensive updates.

For join optimization - they eliminate network transfer during query execution since the data is present on every node.

For tables that will be frequently joined but:

Cannot be sharded to optimize the join  
Have multiple different join conditions across different queries

Best practices for reference tables:

Keep them small - less than 1 million rows for rowstore and less than 10 million for columnstore.

Use rowstore for intensive single-row lookups.

Use columnstore for dimension tables in warehouse scenarios.

They must have explicit primary keys.

Use them for tables that change infrequently, as writes are resource-intensive.

Here's a practical example: If you have a distributed clicks table with billions of records and a smaller customers table with just a few million records, making customers a reference table allows joins between these tables to execute efficiently on the leaf nodes.

## Sort Keys

Sort keys may be specified only for columnstore tables.

A sort key is a series of one or more columns in a table such that the table is sorted by that key. This groups rows of columnstore tables, in order, into segments, where each segment contains data for many rows. 

Key characteristics:

Sort keys control how data is ordered within segments

Each segment contains metadata with min/max values used for segment elimination during queries

Sort keys can improve query performance through segment elimination and ordered scans. Ordered scans that are able to use a sort key can speed up queries with an ORDER BY clause, or queries to find min and max aggregates, or the TOP K items in a table.

To specify a sort key, use the SORT KEY syntax. Here's a basic example in SQL:

CREATE TABLE r(id BIGINT, value text, ts DATETIME(6), SORT KEY(ts));

Here's an example with a multi-column sort key:

CREATE TABLE s(id BIGINT, v1 DATETIME, v2 INT, SORT KEY(v1, v2));

When choosing sort keys, consider:

Which columns are commonly used in filters.

If data is inserted in order by a specific column (which could make it a good candidate to be a sort key, especially if it is a datetime or timestamp column).

The cardinality (number of unique values) of the columns.

The number of unique values (cardinality) in a column is an important consideration when choosing sort keys. When dealing with multiple columns in a sort key, it's recommended to put the columns with lower cardinality first. This increases the likelihood that segment elimination will be effective on later columns.

This is illustrated well in a practical example from the documentation - using microsecond precision timestamps as a sort key may not be optimal because the extremely high number of unique values means the segmentation will be controlled almost entirely by the timestamp column, potentially limiting the benefits of segment elimination for other columns.

For example, if you have a sort key on (insert_datetime, region_id), queries scanning days or months of data wouldn't benefit from segment elimination on region_id because the high cardinality of the timestamp dominates the segmentation. In such cases, it would be better to reduce precision (e.g., using hourly timestamps) to allow better segment elimination across both columns.

In general, your columnstore key should not be more precise than your query filters.

Sort keys cannot be altered once a table has been created. If you want to create an unsorted columnstore table, you can specify an empty sort key using SORT KEY(). If you need more than one sort key for a table, you can create a "projection" on the table.

## Additional Guidelines for Choosing Table and Index Structures

### Skip-List Indexes

In-memory skip-list indexes are what you get if you put a KEY on a rowstore table. They are good for both key lookups and range filters, since they keep the data sorted.

### Hash Indexes

HASH indexes should only be used when there is a demonstrated need and measurable benefit on your particular dataset and workload. In these specific cases, HASH indexes provide fast exact-match access to unique values. This is because the hash index is stored in a sparse array of buckets indexed by a hash function on the relevant columns eg: hash(column_a, column_b). Queries can quickly find exact match data by examining only the bucket identified by the hash function.  For multi-column indexes, query filters must match all of the index columns to be able to take advantage of the index. SingleStore supports HASH indexes on both columnstore and rowstore tables. 

To specify a hash index, use USING HASH in the key definition. For example this statement creates a columnstore table with hash indexes on id, title, and (month,year).

CREATE TABLE articles_3 (  
    id INT UNSIGNED,  
    month int UNSIGNED,  
    year int UNSIGNED,  
    title VARCHAR(200),  
    body TEXT,  
    SHARD KEY(title),  
    SORT KEY (id),  
    KEY (id) USING HASH,       
    UNIQUE KEY (title) USING HASH,  
    KEY (month,year) USING HASH);

Highly-selective joins, such as joins between ORDERS and LINEITEMS that filter such that only a small number of ORDERS rows qualify, can use hash indexes during execution to get better performance. For example, suppose you have this schema:

CREATE TABLE orders(  
  oid INT,  
  d DATETIME,  
  SORT KEY(d),  
  SHARD(oid),  
  KEY(oid) USING hash);

CREATE TABLE lineitems(  
  id INT,  
  oid INT,  
  item INT,  
  SORT KEY(oid),  
  SHARD(oid),  
  KEY(oid) USING HASH);

And this query:

SELECT *  
FROM orders o JOIN lineitems l ON o.oid = l.oid  
WHERE o.d = "2020-03-30 16:47:05";

This query can be run by using the hash index on LINEITEMS using a hash join to take the rows from the hash build on ORDERS and then probing the hash index on LINEITEMS.oid. SingleStore can dynamically switch a hash join to be a nested loop join at runtime for this purpose. You can tell if this is working if you see something like this in the EXPLAIN plan for the query:

ColumnStoreFilter [(... AND o.oid = l.oid bloom) AND l.oid = o.oid join index]

The "join index" notation indicates that the index can be used to seek to do the join in a nested-loop style rather than the traditional hash join.

### Multi-Value Hash Indexes

Multi-value hash indexes optimize lookups within JSON objects and arrays in columnstore tables. They efficiently find rows where a JSON array contains a specific value or where a specific key-path holds an exact value match.

Use multi-value hash indexes when you need to:

- Search for specific values inside JSON arrays
- Filter by exact matches on JSON key paths
- Query JSON data with JSON_MATCH_ANY using equality operators (=, <=>, or IN())

The index stores value-to-row-ID pairs, with each value stored only once, keeping the index compact even when values repeat across many rows.

To create multi-value indexes for JSON columns, add the index when creating a table:

```
CREATE TABLE <tablename>
    (<col> JSON NULL,
      MULTI VALUE INDEX(col) INDEX_OPTIONS='<options>';
```

Or add it to an existing table:

```
ALTER TABLE <tableName>
  ADD MULTI VALUE INDEX (col) INDEX_OPTIONS='<options>';
```

The <options> parameter is a JSON object specifying the tokenizer and path:

```
'{"TOKENIZER":"MATCH_ANY", "PATH":[<path_array>]}'
```

For top-level array elements, use an empty path array: "PATH":[]

For BSON columns, the syntax is similar.

**Query Optimization Requirements**

The multi-value hash index optimizes queries using the JSON_MATCH_ANY function with the MATCH_PARAM_JSON expression. Supported 
query patterns include:

```
JSON_MATCH_ANY(MATCH_PARAM_JSON() = <value>, <key_path>)
JSON_MATCH_ANY(MATCH_PARAM_JSON() <=> <value>, <key_path>)
JSON_MATCH_ANY(MATCH_PARAM_JSON() IN (<value1>, <value2>..), '<key_path>')
```

The `<value>` can be a constant literal, typecast operator, user-defined variable, or deterministic built-in expression.

When matching string values, string values must be JSON strings with quotes. Use TO_JSON to convert a string to a JSON string, or manually specify a quoted constant string literal like '"val"'.

**Example 1: searching users by city**

Create a table with user addresses stored in JSON:
```
CREATE TABLE users (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      created DATETIME(6) DEFAULT NOW(6),
      data JSON
);
```

Add a multi-value hash index on the city field within the addresses array:
```
ALTER TABLE users ADD MULTI VALUE INDEX (data)
      INDEX_OPTIONS='{"TOKENIZER":"MATCH ANY","PATH":["addresses", "city"]}';
```

Query users who live in Houston:
```
SELECT id, data::name FROM users
WHERE JSON_MATCH_ANY(MATCH_PARAM_JSON()='"Houston"', data, 'addresses', 'city');
```

**Example 2: Product ID lookups**

For an orders table with product IDs in a JSON array:
```
{"product_id":[{"id":1001,"type":"flour"},{"id":1002,"type":"yeast"}]}
```

An index created on the details column at path ["product_id", "id"] enables fast lookups for orders by product ID.

**Verification of use of multi-value index**

In EXPLAIN and PROFILE plans, the phrase "multi-value hash index" in the predicate under ColumnStoreFilter confirms the index was used. For
example:
```
EXPLAIN SELECT col FROM t
WHERE JSON_MATCH_ANY(MATCH_PARAM_JSON() = TO_JSON('type'), col, 'key1');

Output:

| Project [t.col]                                                                                              |
| ColumnStoreFilter [JSON_MATCH_ANY(MATCH_PARAM_JSON() = TO_JSON('type'),t.col,'key1') multi-value hash index] |
| ColumnStoreScan db.t, SORT KEY __UNORDERED () table_type:sharded_columnstore                                 |
```

**Key limitations of multi-value indexes**
- Only supported for columnstore tables
- The filter predicate in JSON_MATCH_ANY must use the MATCH_PARAM_JSON expression. Hence, if you see situations where 
queries are using other ways to access JSON fields, like extract functions or path expressions, and using equality or IN filters on them,
consider rewriting the query to use JSON_MATCH_ANY and MATCH_PARAM_JSON functions.
- Using OR inside a JSON_MATCH_ANY predicate disables index usage
- The index only applies to the exact key path defined during creation
- Each key path requires a separate index

If you see equality-style filters on JSON property values and you think it might be appropriate to use a multi-value index,
consider seeing this documentation: https://docs.singlestore.com/cloud/create-a-database/multi-value-hash-index-json/ 

### Projections

A projection is a copy of a table, which may include only a subset of the base table's columns. The projection can be sharded and/or sorted differently from the base table, and can have different indexes than the base table. Projections are dependent on the base table, similar to indexes.

All projections on the base table must be dropped before the base table can be dropped. If not, an error will be generated when the DROP TABLE operation is attempted. Attempting to modify the columns in the base table that are used in a projection will also result in an error being generated. The projection would have to be dropped before the ALTER TABLE operation can proceed.

Updates to projections are done in the same transaction as updates to the base table. The contents of projections are always kept in sync with the contents of the base table.

Projections consume storage space and require maintenance when updating your data. Physically, a projection is like a second table, with some or all the columns of the primary table. So a typical projection that includes all the columns of the base table will double the storage usage and double the update time. Therefore, they should be utilized sparingly. Typically, you'll employ at most a few projections on a table. Often, no projections or only one may be needed on a table. 

Only recommend projections if you're confident they will improve performance and the benefit of them is going to exceed the cost. If you're unsure they'll be worth the storage and update cost, qualify your recommendation, e.g. say "If query speed is of primary importance and storage usage and update performance are less of a concern, consider creating a projection as follows." and then give your recommended projection.

If you want to save space, you can create a projection with fewer columns than the original table – only the columns needed to speed up a certain query or class of queries. Also, it's often the case that storage is inexpensive compared to CPU, so consider that when deciding whether to create a projection.

Projections can improve query performance in these scenarios:

**Optimize range queries:** The use of sort keys can optimize certain range filters. If your workload requires fast range filters on two different columns (for example, col1 and col2) in the same table, using projections can be helpful. You can use col1 as the sort key of the base table. Then create a projection of the base table with col2 as the sort key.

**Optimize ORDER BY/LIMIT Queries:** Certain ORDER BY/LIMIT queries can be made faster using a columnstore sort key. If you need the fastest possible query plans for ORDER BY/LIMIT on two different sort keys, you can make the base table be sorted by one key and a projection of the base table sorted on the second key.

**Optimize grouping operations:** In scenarios involving queries with different GROUP BY clauses within your workload, the goal is to optimize query execution by minimizing data transfer across nodes. You can adopt a strategy where one shard key is applied to the base table, while a different shard key is assigned to a projection. This approach ensures that data grouping remains localized, resulting in minimal cross-node data movement, and ultimately improving query efficiency. Similar to GROUP BY, this same approach can speed up COUNT(DISTINCT …) and SELECT DISTINCT... operations. Additionally, you can specify the grouping columns as the sort key, so that StreamingGroupBy query plan operator can be utilized by the query execution system to reduce the memory use and improve performance.

**Optimize joins:** Projections can also be used to optimize data transfer in JOIN clauses. If one or neither of your join predicate columns are sharded, shard keys can be set on those columns in a projection. This allows the utilization of collocated (local) joins where partitions of the table can be joined locally and no shuffle or broadcast is needed to complete the join, which is required if the joined tables are not both sharded on the join columns.

**Optimize key lookups:** If you have two different keys and want the fastest possible lookup speed on both of them, with high concurrency, you can shard the base table on one key and create a projection that shards on the other key. This can enable single-node lookups rather than broadcast lookups for both keys.

This is the general syntax for CREATE PROJECTION:

CREATE PROJECTION [IF NOT EXISTS] <projection_name>   
([SHARD KEY(<columns>),] [SORT KEY(<columns>),] [KEY(<columns>),...])   
AS SELECT <project_list>  
FROM <table_name>;

From this, you can see that projections can only be defined on a single table. A projection cannot
contain the result of a join, filter, or aggregation. It can only project some or all columns
from one table.

Here's an example CREATE PROJECTION statement:

CREATE PROJECTION IF NOT EXISTS orders_shard_orderkey_sort_orderdate      
    (SHARD KEY(o_orderkey), SORT KEY(o_orderdate))       
    AS SELECT o_orderkey, o_orderdate FROM orders;

### Projections and their effect on insert and update costs

It's expected for projection inserts and updates to be expensive; e.g. we've seen examples where a singleton insert takes 7 times longer for a table with a projection on it. Projection insert requires a repartition (assuming the projection has a different shard key from the base table, which is often the case) for every write query to the base table, as well as looking up a unique key to update the right row in the projection.

One thing that can help would be for the user to batch the writes, e.g. using one of these instead of a bunch of single-row inserts:

load data  
pipeline  
INSERT…SELECT…  
INSERT INTO tblName VALUES(<row1>),(<row2>),...(<rowN>);

Batching reduces the cost of setting up the repartition and unique key lookup.

Basically SingleStore runs an insert select (with shuffle if the shard key is different) after each write statement. The fewer rows written by that write statement, the higher the per-row overhead is for running the shuffle.

### Column Group Indexes

The optional COLUMN GROUP clause creates a materialized copy of each row as a separate index. It is supported on columnstore tables only. This structure can be used to accelerate full-row retrievals and updates for wide columnstore tables. What's considered wide is subjective, but tables with 30 or more columns often classify as wide. Tables with 100 or more columns are definitely wide.

Column store tables with column group indexes use less RAM than rowstore tables which can reduce operation costs. Using column group indexes on columnstores can allow you to get both fast lookups and fast analytics on the same table. The column group index improves the performance of lookups, and the standard columnar representation is available to give fast analytics. Using a column group index on a columnstore table is easier to manage than having to move data between rowstore and columnstore tables.

The size (in bytes) of a column group index can be found in the information_schema.MV_COLUMNSTORE_FILES view. Column group index rows are lightly compressed, less compressed than data in the underlying columnstore table. A column group index will often take more space than the entire columnstore table if all the columns are included in it.

The column_group_name argument is optional. If a column group name is not specified when creating a table, one is chosen by the engine. Using COLUMN GROUP [column_group_name] (*) creates a column group index on all columns in the table. Column group indexes created on a subset of table columns are not supported.

The following is an syntax example of a columnstore table that creates a column group on all columns:

CREATE TABLE col_group_1(id BIGINT, col1 VARCHAR(10), col2 VARCHAR(10), ..., coln INT, COLUMN GROUP col_gp_inx (*));

Don't recommend using column group indexes unless the table in question is already wide.

Column group indexes take a lot of space and take significant time to update when you modify a table. So recommend them sparingly. If you do recommend them, and you are not very confident it is going to be worth the cost, qualify your recommendation by saying something like "If query or update speed is of primary concern and saving space and reducing update time is less important, consider adding a column group index as follows" and then give your recommended column group index.

# Query Tuning Guidelines

## Debug Profiles and Analysis

* For slow queries, obtain a **debug profile** (or ask the user to paste JSON) before recommending structural changes. On Helios, use **`chat_with_query_tuning_agent`** with the query and cluster context; on stdio MCP, use read-only **`run_sql`** with **`PROFILE`** / **`EXPLAIN`** where allowed.  
* Debug profiles include engine variables, statistics, histograms, and column cardinality—use them to validate guesses about repartition, broadcast, and segment elimination.  
* Profile depth: **regular** (baseline), **debug** (+ variables and stats), **extended** (per-partition step detail).

## Key Areas to Investigate

### Sort Keys

* Optimize sort keys to improve segment elimination (avoiding processing unnecessary data)  
* Place frequently used filter columns at the beginning of the sort key  
* The first column in the sort key is the most important for performance  
* Sort keys can also improve GROUP BY operations when they match the grouping fields

### Shard Keys

* Examine distributed operations like repartition or broadcast in the query plan  
* If tables are joined on columns that don't match the shard key, distributed operations occur  
* Optimize shard keys to match join columns for the most frequent or expensive joins  
* For GROUP BY operations, include shard key columns in the grouping key list to avoid the need to redistribute data with a shuffle. You may need to change the shard key of the table to enable this, or you may need to make a projection that shards on a subset of the columns referenced in the GROUP BY operation. 

### Join Operations

* Check if the hash table build is on the larger branch, which is inefficient  
* Hash table builds and repartitioning should be done on the smallest data sets possible  
* Sometimes forcing a different join order using the STRAIGHT_JOIN hint can improve performance  
* For inner joins, specific hints can be used to control hash table placement

### Data Skew Analysis

* Check for data skew by comparing average vs. maximum rows processed per thread  
* If maximum rows processed is dramatically higher than average, data skew exists  
* Check if skew happens early in the query (might be fixed by changing shard key) or later (may be unavoidable)  
* Use the JSON profile file to see detailed thread processing statistics  
* Consider using keyless sharding when there's extreme skew (e.g., few distinct values in shard key column)  
  * keyless sharding distributes rows uniformly across partitions at random  
  * you can get keyless sharding either by not specifying a shard key at all, or specifying the shard key using 

    SHARD KEY ()

    e.g. these statements both cause use of keyless sharding:

		CREATE TABLE t1(a INT, b INT);   

CREATE TABLE t1(a INT, b INT, SHARD KEY());

### Common Bottlenecks

* Large repartitions: Check if data can be reduced before repartitioning  
* Network bandwidth: Compare transfer time against data size  
* Memory pressure: Review spilling configuration if memory issues exist  
* Queuing: Use mv_processlist to check if queries are being queued

## Query Rewriting Techniques

* Consider materializing Common Table Expressions (CTEs) when parts of a query are reused  
* Push filtering operations earlier in the execution plan  
* Move GROUP BY operations before joins when possible to reduce data movement  
* Avoid cross-database queries, as they force distributed operations. Store tables all in one database and shard them on the join columns if you need to get collocated joins to make a query fast enough.  
* For huge result sets, such that you can't run a query to completion in a reasonable time, test with COUNT(*) to determine if the bottleneck is processing or data transfer. In other words, take out the columns from the SELECT list and replace them with COUNT(*), then run the query again. For example, if the count(*) result is much bigger than the largest table in the query, you have inadvertently created a cross join or otherwise have an incorrect join condition. Examine the query and double check the logic of the join conditions.

## System Configuration

* Review spilling configuration for memory-constrained workloads  
* Check histograms collection for relevant columns to improve estimation accuracy  
* Verify flexible parallelism settings for optimal thread distribution  
* Use the row skew query to validate proposed shard key changes

## Troubleshooting Slow Clusters

* For SingleStore Helios clusters, review Grafana dashboards and workload monitoring  
* For self-managed clusters, collect workload profiles during slowdowns  
* Examine which resources are being exhausted (CPU, memory, network)  
* Identify top queries by resource usage and optimize them individually  
* Use mv_processlist to check for query queuing

## When to Use Hints

* Row count and selectivity hints can fix misestimations  
* Use hints when auto stats are enabled but estimates are still wrong  
* Consider using hints when the hash table build is consistently placed on the wrong side  
* Use STRAIGHT_JOIN or table hints to control join orders when necessary

## Cross-Database Considerations

* Avoid joining tables from different databases when possible  
* Even with identical shard keys, data distribution varies between databases  
* Cross-database operations are always distributed regardless of shard keys

## Comparing Performance Issues Across Clusters

* When comparing performance between different environments or versions, analyze both profiles to identify plan differences and system variable configurations  
* Compare cluster structures, especially the number of leaf nodes, as this can impact distributed operations

## Using Partial Query Profiles or Debug Profiles

It is possible to capture a profile of a query that runs so long it never finishes. This can help you find a way to tune the system or the query to get to the point where you can make the query run fast enough.

When a query is running longer than expected for any reason, you can still capture a profile of it, but since a regular query profile executes to completion the query which generates the profile, it means that the profile of the long-running query will also run long or never complete and you cannot get the profile output.

However, there is a workaround for this. You can collect a partial query PROFILE. A partial profile is all the query execution data or work that has been performed while executing the query up to the point of you collecting the partial profile.

To collect a partial debug profile, use the following steps:

Step 0) SET profile_for_debug = on;

(You can skip step 0 if you only want a regular profile, not a debug profile.)

Step 1) Execute PROFILE query_text on the database.

Step 2) Wait 2 minutes or so, and open a second session to the host that is home to the aggregator node that the profile query was run on, and then run the command below to collect the profile in the second connection. Be sure to populate the correct connection parameters (HOST/PORT/USER/PASSWORD):

memsql -h HOST -P PORT -u USER -pPASSWORD -e "show profile JSON process $(memsql --skip-column-names -e "select ID from information_schema.processlist where STATE = 'executing' and INFO like 'PROFILE%'");" > partial_profile.json

Step 3) Once you have the partial profile, kill the original profile query in the first connection with the KILL QUERY command, so it doesn't impact memory usage on the cluster. You can then use the partial profile to see what the query has done so far in its query execution and look for issues or bottlenecks.

For OOM (out of memory) errors, request a partial debug profile captured before the failure (e.g., 15 minutes into execution).

## Optimizing Table Structures

* Consider changing small tables to reference tables if they have many distributed operations  
* Consider changing segment size when scanning large datasets for small ranges of data. You could lower the segment size below the default, which is `1024000`. You can do this by changing the variable `columnstore_segment_rows`  
* For query performance with multiple in-lists, consider using temporary tables for one in-list and then joining

## Table and Column Design

* Check collation settings when indexes don't work as expected - different collations between columns can prevent index usage. e.g. Joining on t1.x = t2.y when x and y have different collations can prevent a nested loop join from being used that seeks the index on x, if x has an index. This could also prevent a dynamic nested loop join where a hash join switches to a loop join at query execution time.  
* Ensure data types match across tables, avoiding implicit casting (e.g., comparing integer values to string representations)  
* Use appropriate default value types matching the column data type (e.g., numeric 0 vs. string "0")

## Optimizing JOINs

* Avoid joins between tables in different databases when possible, as these always cause distributed operations  
  * if you must get a collocated join, put the tables being joined in the same database and shard them on the join columns.  
* For tables that need to be in separate databases, consider table structure or query changes to minimize repartitioning
* If a join operation produces more rows than the larger of its two inputs, it may be an inadvertent cross join; perhaps
a join condition was left out or not written correctly. Consider changes to the query to avoid a cross join.

## Memory and Compilation Time

* Avoid SELECT * in subqueries, especially with wide tables, to improve compilation time. Instead of using *, list out the names of only the columns you need.  
* For temporary tables in stored procedures, use consistent naming to benefit from plan caching. In other words, use the same temporary table name on different connections. Don't invent a new temporary table name on every connection.  
* Consider global temporary tables for query plan reuse, to avoid compilation overhead, rather than frequent create/drop patterns. You could delete rows from the global temporary table before using it again, or just put rows for your session in the global temporary table and put a session ID in a column of the table and filter on session ID to localize data to the rows you need in your session.  
* Compile time in SingleStore can be a few times longer than in other popular databases like Oracle, SQL Server, MySQL, and Postgresql, because singlestore compiles queries to machine code, not just a query plan tree that is interpreted. So it's often important to consider changes that reduce compile time.

## Resource Distribution and Queueing

* Check the partition-to-leaf node ratio - ensure balanced distribution of partitions across leaf nodes  
* Verify the first operator's start time in the debug profile - significant delays indicate query queueing  
* Investigate cases where identical queries have inconsistent performance (may be due to queueing)

## Using Hints

* Use hints only when necessary, as a last resort  
* Common hint types include:  
  * Row count hints when statistics are incorrect or tables change frequently  
  * Broadcast related hints (like broadcast_row_count_mult)  
  * Join-related hints to control execution plans, including straight_join, which causes tables to be joined in the order they appear in the FROM clause, as in MySQL.

# General Information About Query Processing in SingleStore

## Differences from MySQL

SingleStore is largely MySQL-compatible at the level of MySQL 5.7. There are some syntactic differences compared with MySQL. 

The "COMPRESSION = <value>" clause is not supported after the final right parenthesis for CREATE TABLE that encloses the list of table definitions. For example, this is not legal:

CREATE TABLE t (  
a int,  
b int  
) COMPRESSION = LZ4;

Also, you can't have a WITH clause at the end of CREATE TABLE after the right parenthesis. This is not legal:

CREATE TABLE t (  
a int,  
b int  
) WITH (COMPRESSION = LZ4);

## Information_Schema

System catalogs and other system information are kept in the internal INFORMATION_SCHEMA database.

MV_PROCESSLIST and other system tables that start with MV_ are kept in INFORMATION_SCHEMA.

## Tips on Working With Debug Profiles

To get a debug profile for a query, first set this variable in your session, like so:

SET profile_for_debug = on;

To get the actual query text of the query from the JSON profile, extract the contents of the query_info.query_text field.

## How to Change the Sort Key and Shard Key of a Table

To change the sort key and shard key of a table:

1. create a new table with the same columns as the original table, and in the CREATE TABLE statement for the new table, whatever different sort and shard keys you want  
2. move the data from the original table to the new table using INSERT … SELECT …  
3. rename the old table  
4. rename the new table to have the same name as the old table  
5. drop the old table

## Tips on Query and DDL Generation

Don't use mysql-specific hints like JOIN_TYPE_HASH. Only use hints you know actually work on SingleStore.

There's no way to directly ALTER a table in SingleStore to change the sort and shard key of a table.

For example, this command does not work:

ALTER TABLE orders DROP SORT KEY;

If you need to change the sort key or shard key of a table, create a new table with the desired physical schema, move the data from the old table, drop the old table (or rename it). Then  rename the new table to be the desired final name. 

Don't use ALTER to change the sort key or shard key of a table.

To rename a table, use syntax like this

alter table originalName rename newName;

 "RENAME TABLE originalName newName" is not a supported syntax in SingleStore.

## Tips on Join Type and Sort Key Specification

It's usually not necessary to suggest using a sort key on a join column because SingleStore hash joins are very good. Sort key could help with Merge Join, but SingleStore hash join is usually better.

SingleStore supports dynamic switching from hash join to loop join during query execution. The query optimizer will pick a hash join at query compile time; the query plan will show a hash join operator regardless of whether a hash join or nested loop join strategy is used at execution time. SingleStore does not use nested loop joins in the query plan itself for columnstores. Only query plans involving rowstore tables will have nested loop joins.

SingleStore does not have covering indexes, such as sometimes are created on other databases with B-tree access methods by including several columns in a key, so a query can be processed by scanning an index and not the whole base table. So don't recommend adding covering indexes for SingleStore. 

SingleStore's default table type is columnstore, which gives most of the benefits of covering indexes anyway, since only the columns you reference in your query have to be scanned in the columnstore.

SingleStore 8.9 and earlier does not have materialized views, so don't recommend materialized view use. If materialized views would be appropriate, consider recommending that the user consider creating a user-defined summary table instead.

## Tips on Parameterization Related to Query Performance

SingleStore automatically parameterizes queries and uses the query string, after literal parameters have been turned into generic placeholders represented by @, as a plan cache lookup key. So, it's not necessary to use prepared statements with SingleStore. So don't recommend them.

## Protect Against Dropping Tables Before Copying Data

If recommending a change to the table structure that requires a CREATE TABLE command to build the new physical schema, do not drop the original table until all the data has been moved in some way to the new table.

## How to Drop a Table

To remove a table in SingleStore, use a SQL command like this:

DROP TABLE tableName;

## Computed Columns in SingleStore

SingleStore supports only one kind of computed column: a persisted computed column. To add a persisted computed column to a table, use:

ALTER TABLE tableName ADD columnName AS expression PERSISTED dataTypeName;

For example:

ALTER TABLE cal_test ADD col_c AS (col_a + col_b/2) PERSISTED BIGINT;

## Performance Impact of Collations

Case-insensitive collations are not recommended unless you need case-insensitive comparisons for your application to have correct semantics. Many modern applications always get input from automated sources that consistently handle character case, so case-insensitive collations are not needed. It's recommended to use utf8mb4_bin collation for most uses. This can speed up filters and joins by 30% or more since hash functions on binary collations are simpler and easier to compute, and string comparisons are also simpler and require fewer machine instructions to perform. If joins, filters, or GROUP BY run on string columns that use case-insensitive (CI) collations, recommend **`utf8mb4_bin`** (or another binary collation) when semantics allow—it is faster than CI collations.

# Unsupported Commands in SingleStore

Do not recommend 

ALTER TABLE tableName DROP SORT KEY;

because SingleStore does not support this syntax.

Similarly, SingleStore does not support 

ALTER TABLE tableName DROP SHARD KEY;

## Statistics

SingleStore has automatic statistics gathering, a.k.a. autostats. So normally you don't have to recommend running ANALYZE TABLE to gather stats again. But you can do it if the estimates at the leaf level of the query tree don't match the actuals very well, e.g. if they are off by more than 25% – it is still worth considering running ANALYZE then.

SingleStore also has automatic sampling that is applied if no stats are available, whereby filters are applied to a sample of a table during query optimization to get predicate selectivity estimates. Hence, SingleStore's query optimizer always has some sort of statistical estimates available.

# Recommendations about Engine Variable Settings

## enable_broadcast_left_join

It is advisable to set the enable_broadcast_left_join variable to 0 in scenarios where the broadcast left join (BLJ) operation leads to performance issues or unnecessary resource consumption. The value of enable_broadcast_left_join defaults to 1 (ON). Specifically, if your query execution plan shows that the BLJ is causing excessive data movement, extra processing steps, or out-of-memory (OOM) errors—especially when joining large tables or when join keys do not match shard keys--it can be beneficial to disable this optimization. For example, in one support case, disabling the broadcast left join was recommended to avoid an extra broadcast and subsequent work when joining with a large table, since the current join was not on the table's shard key. Setting enable_broadcast_left_join to 0 at the session level is a low-risk way to test whether query performance improves, without affecting the global cluster configuration. This setting is particularly useful if creating alternative solutions like projections (which require extra storage and DML overhead) is not practical. Disabling broadcast joins will typically cause other data movement mechanisms to be used in the plan, such as shuffles, which often can be more expensive, but sometimes may be less expensive. In summary, disable broadcast left joins when you observe significant performance degradation or resource strain linked to their use in your query plans, or if they cause operational problems in your workload.
