FROM dockerhub.azk8s.cn/library/openjdk:11-jre-slim

ENV HADOOP_VERSION=3.3.6
ENV HIVE_VERSION=4.0.0
ENV HADOOP_HOME=/opt/hadoop
ENV HIVE_HOME=/opt/hive
ENV HADOOP_CONF_DIR=$HADOOP_HOME/etc/hadoop
ENV HIVE_CONF_DIR=$HIVE_HOME/conf
ENV PATH=$PATH:$HADOOP_HOME/bin:$HADOOP_HOME/sbin:$HIVE_HOME/bin
ENV JAVA_HOME=/usr/local/openjdk-11

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    net-tools \
    procps \
    && rm -rf /var/lib/apt/lists/*

# Download Hadoop
RUN curl -fsSL \
    https://mirrors.huaweicloud.com/apache/hadoop/common/hadoop-${HADOOP_VERSION}/hadoop-${HADOOP_VERSION}.tar.gz \
    -o /tmp/hadoop.tar.gz && \
    tar -xzf /tmp/hadoop.tar.gz -C /opt && \
    mv /opt/hadoop-${HADOOP_VERSION} ${HADOOP_HOME} && \
    rm /tmp/hadoop.tar.gz

# Download Hive
RUN curl -fsSL \
    https://mirrors.huaweicloud.com/apache/hive/hive-${HIVE_VERSION}/apache-hive-${HIVE_VERSION}-bin.tar.gz \
    -o /tmp/hive.tar.gz && \
    tar -xzf /tmp/hive.tar.gz -C /opt && \
    mv /opt/apache-hive-${HIVE_VERSION}-bin ${HIVE_HOME} && \
    rm /tmp/hive.tar.gz

# Download PostgreSQL JDBC driver for Hive Metastore
RUN curl -fsSL \
    https://jdbc.postgresql.org/download/postgresql-42.7.3.jar \
    -o ${HIVE_HOME}/lib/postgresql-jdbc.jar

COPY hive-site.xml ${HIVE_CONF_DIR}/

EXPOSE 9083

CMD ["bash"]
