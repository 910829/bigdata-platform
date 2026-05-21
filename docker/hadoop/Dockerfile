FROM dockerhub.azk8s.cn/library/openjdk:11-jre-slim

ENV HADOOP_VERSION=3.3.6
ENV HADOOP_HOME=/opt/hadoop
ENV HADOOP_CONF_DIR=$HADOOP_HOME/etc/hadoop
ENV PATH=$PATH:$HADOOP_HOME/bin:$HADOOP_HOME/sbin
ENV JAVA_HOME=/usr/local/openjdk-11
ENV USER=root

# Install required packages
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssh-server \
    curl \
    net-tools \
    procps \
    && rm -rf /var/lib/apt/lists/*

# Setup SSH for Hadoop
RUN ssh-keygen -t rsa -P '' -f ~/.ssh/id_rsa && \
    cat ~/.ssh/id_rsa.pub >> ~/.ssh/authorized_keys && \
    chmod 0600 ~/.ssh/authorized_keys

# Download Hadoop from Huawei Cloud mirror
RUN curl -fsSL \
    https://mirrors.huaweicloud.com/apache/hadoop/common/hadoop-${HADOOP_VERSION}/hadoop-${HADOOP_VERSION}.tar.gz \
    -o /tmp/hadoop.tar.gz && \
    tar -xzf /tmp/hadoop.tar.gz -C /opt && \
    mv /opt/hadoop-${HADOOP_VERSION} ${HADOOP_HOME} && \
    rm /tmp/hadoop.tar.gz

# Create HDFS directories
RUN mkdir -p /hadoop/dfs/name /hadoop/dfs/data /tmp/hadoop-root

# Copy config files
COPY core-site.xml hdfs-site.xml ${HADOOP_CONF_DIR}/

# Format namenode on first run (handled by entrypoint)
EXPOSE 9870 8020 9864 8088 19888

CMD ["bash"]
